import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { PILOT_SYSTEM_PROMPT } from '../lib/researchBackground';
import { SAMPLE_KPIS } from '../lib/sampleData';
import { askPilot, checkLive, DEFAULT_RATE_LIMIT_WAIT_SECONDS, POLLINATIONS_MODEL } from '../lib/pollinations';
import type { ChatMessage, LiveStatus } from '../lib/types';

export type LimitKind = 'daily' | 'rate' | '';

const LIVE_CHECK_KEY = 'pollinations-live-check';
const MAX_RETRIES = 3;

/** Sleep that can be cut short by an AbortSignal. Returns false if aborted. */
function sleepWithSignal(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Counts down one second at a time. Returns false if aborted before the end. */
async function waitWithCountdown(
  seconds: number,
  signal: AbortSignal,
  onTick: (remaining: number) => void,
): Promise<boolean> {
  let remaining = seconds;
  onTick(remaining);
  while (remaining > 0) {
    const ok = await sleepWithSignal(1000, signal);
    if (!ok) return false;
    remaining -= 1;
    onTick(remaining);
  }
  return true;
}

function liveFromCheck(listed: boolean | undefined, error: unknown): LiveStatus {
  if (error) return 'offline';
  if (listed === undefined) return 'checking';
  return listed ? 'live' : 'offline';
}

export function statusLabelFor(live: LiveStatus, limitKind: LimitKind, rateWait: number): string {
  switch (live) {
    case 'live':
      return `Live: ${POLLINATIONS_MODEL}`;
    case 'limited':
      return limitKind === 'rate' ? `Busy: one reply every ~${rateWait}s` : 'Daily limit hit';
    case 'offline':
      return 'Offline';
    case 'checking':
      return 'Checking model…';
  }
}

function buildAskContext(question: string): string {
  return (
    `${PILOT_SYSTEM_PROMPT} Dashboard now: p95 ${SAMPLE_KPIS.p95Ms} ms, ` +
    `output ${SAMPLE_KPIS.tokPerSec} tok/s, GPU ${SAMPLE_KPIS.gpuUtilPct}%, cost $${SAMPLE_KPIS.costPer1k} per 1k tokens. ` +
    `Fleet: 3x H100 + 1x A10G. Question: ${question}`
  );
}

export function useAskPilot() {
  const modelCheck = useSWR<boolean>(
    LIVE_CHECK_KEY,
    (_key: string, { signal }: { signal: AbortSignal }) => checkLive(signal),
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false },
  );

  // Set by Ask Pilot replies (limited, live, offline). Null means "use the model check".
  const [liveOverride, setLiveOverride] = useState<LiveStatus | null>(null);
  const live = liveOverride ?? liveFromCheck(modelCheck.data, modelCheck.error);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState('');
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [limitKind, setLimitKind] = useState<LimitKind>('');
  const [rateWait, setRateWait] = useState(DEFAULT_RATE_LIMIT_WAIT_SECONDS);
  const askControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => askControllerRef.current?.abort(), []);

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || asking || live === 'offline') return;
      setChatError('');
      setLimitKind('');
      setAsking(true);
      setMessages((prev) => [...prev, { role: 'user', text: q }]);
      setQuestion('');
      const controller = new AbortController();
      askControllerRef.current = controller;
      const context = buildAskContext(q);
      try {
        let result = await askPilot(context, controller.signal);
        let retries = 0;
        // 402 rate limit: wait the seconds the provider asked for, show a
        // countdown, and retry on our own — up to MAX_RETRIES retries.
        while (!result.ok && result.retryable && retries < MAX_RETRIES && !controller.signal.aborted) {
          retries += 1;
          const wait = result.waitSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS;
          setRateWait(wait);
          setLimitKind('rate');
          setLiveOverride('limited');
          const waited = await waitWithCountdown(wait, controller.signal, setRetryCountdown);
          setRetryCountdown(null);
          if (!waited) return;
          result = await askPilot(context, controller.signal);
        }
        if (controller.signal.aborted) return;
        if (result.ok) setLiveOverride('live');
        if (result.limited) {
          setLiveOverride('limited');
          setLimitKind(result.retryable ? 'rate' : 'daily');
        }
        const exhausted = !result.ok && result.retryable && retries >= MAX_RETRIES;
        const text = exhausted
          ? `The model is still busy after ${MAX_RETRIES} retries. It allows about one reply every ${result.waitSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS} seconds. Your question is back in the box — tap Ask to resend. No answer was faked.`
          : result.text;
        setMessages((prev) => [...prev, { role: 'pilot', text, ms: result.ms }]);
        if (!result.ok) {
          // Never lose the question: put it back in the input on any failure.
          setQuestion(q);
          if (!result.limited) setChatError(result.text);
        }
      } catch {
        if (controller.signal.aborted) return;
        setLiveOverride('offline');
        setQuestion(q);
        setMessages((prev) => [
          ...prev,
          { role: 'pilot', text: 'Could not reach the model. Check your connection and try again. No answer was faked.' },
        ]);
      } finally {
        setRetryCountdown(null);
        setAsking(false);
      }
    },
    [asking, live],
  );

  return {
    live,
    limitKind,
    rateWait,
    messages,
    question,
    setQuestion,
    asking,
    chatError,
    retryCountdown,
    ask,
  };
}

export type AskPilotState = ReturnType<typeof useAskPilot>;
