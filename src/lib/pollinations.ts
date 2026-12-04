export const POLLINATIONS_BASE = 'https://text.pollinations.ai';
export const POLLINATIONS_MODEL = 'openai-fast';

/** Fallback wait when the provider's 402 body gives no wait time. */
export const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 45;

const MODEL_CHECK_TIMEOUT_MS = 10_000;
const ASK_TIMEOUT_MS = 90_000;

/**
 * The system prompt forbids naming papers, venues, or citations. This guard
 * enforces that rule in code: a reply that names one is hidden, not shown.
 */
const NAMED_SOURCE_PATTERN =
  /\barxiv\b|et al\.|doi\.org|\b(?:OSDI|SOSP|NeurIPS|ICML|MLSys)\b|\b(?:PagedAttention|FlashAttention|Sarathi|SGLang|RadixAttention|AWQ|Orca|Leviathan)\b/i;

export interface ModelEntry {
  name: string;
  tier?: string;
}

function withTimeout(signal: AbortSignal, ms: number): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(ms)]);
}

/**
 * Live is true only when "openai-fast" is actually present in the
 * provider's /models list. Anything else is offline, never assumed live.
 */
export async function checkLive(signal: AbortSignal): Promise<boolean> {
  const res = await fetch(`${POLLINATIONS_BASE}/models`, {
    signal: withTimeout(signal, MODEL_CHECK_TIMEOUT_MS),
  });
  if (!res.ok) return false;
  const models = (await res.json()) as ModelEntry[];
  return models.some((m) => m.name === POLLINATIONS_MODEL);
}

export interface AskResult {
  ok: boolean;
  text: string;
  ms: number;
  limited: boolean;
  /** Seconds the provider asked us to wait (402 only). */
  waitSeconds?: number;
  /** True when the caller should wait and retry on its own (402 only). */
  retryable?: boolean;
}

/**
 * Read the wait seconds from a 402 response body. The provider's
 * format can change, so try, in order: a JSON field (wait, wait_seconds,
 * retry_after, retryAfter, seconds), a "wait N seconds" phrase in text,
 * then any number next to "second". Fall back to 45 seconds and say so.
 */
export function parseWaitSeconds(body: string): number {
  const trimmed = body.trim();
  if (trimmed) {
    try {
      const data = JSON.parse(trimmed) as Record<string, unknown>;
      const candidates = [
        data.wait,
        data.wait_seconds,
        data.waitSeconds,
        data.retry_after,
        data.retryAfter,
        data.retry_after_seconds,
        data.seconds,
      ];
      for (const value of candidates) {
        const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
        if (Number.isFinite(n) && n > 0) return Math.min(Math.ceil(n), 300);
      }
      const message = typeof data.message === 'string' ? data.message : '';
      const fromMessage = parseWaitSecondsFromText(message);
      if (fromMessage !== null) return fromMessage;
    } catch {
      // Not JSON — fall through to the plain-text parse below.
    }
    const fromText = parseWaitSecondsFromText(trimmed);
    if (fromText !== null) return fromText;
  }
  return DEFAULT_RATE_LIMIT_WAIT_SECONDS;
}

function parseWaitSecondsFromText(text: string): number | null {
  const waitMatch = /wait[^0-9]{0,20}(\d+)\s*(?:seconds?|secs?|s)\b/i.exec(text);
  if (waitMatch) return Math.min(Math.ceil(Number(waitMatch[1])), 300);
  const secondsMatch = /(\d+)\s*(?:seconds?|secs?)\b/i.exec(text);
  if (secondsMatch) return Math.min(Math.ceil(Number(secondsMatch[1])), 300);
  return null;
}

/** Ask the live model. No API key. Returns a clear limit message on 429. */
export async function askPilot(prompt: string, signal: AbortSignal): Promise<AskResult> {
  const started = performance.now();
  const url = `${POLLINATIONS_BASE}/${encodeURIComponent(prompt)}?model=${POLLINATIONS_MODEL}`;
  const res = await fetch(url, { signal: withTimeout(signal, ASK_TIMEOUT_MS) });
  const ms = Math.round(performance.now() - started);
  if (res.status === 402) {
    // Rate limit: about one reply every 45 seconds per network.
    // The caller retries on its own after the wait the provider asked for.
    const body = await res.text().catch(() => '');
    const waitSeconds = parseWaitSeconds(body);
    return {
      ok: false,
      ms,
      limited: true,
      retryable: true,
      waitSeconds,
      text: `The model is busy right now (HTTP 402). It allows about one reply every ${waitSeconds} seconds. Retrying in ${waitSeconds}s… No answer was faked.`,
    };
  }
  if (res.status === 429) {
    return {
      ok: false,
      ms,
      limited: true,
      retryable: false,
      text: 'The daily limit was hit (HTTP 429). No answer was faked. Try again later, or retry with a shorter prompt.',
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      ms,
      limited: false,
      retryable: false,
      text: `The model returned HTTP ${res.status}. No answer was faked. Check your connection and try again.`,
    };
  }
  const text = (await res.text()).trim();
  if (!text) {
    return {
      ok: false,
      ms,
      limited: false,
      retryable: false,
      text: 'The model returned an empty reply. No answer was faked.',
    };
  }
  if (NAMED_SOURCE_PATTERN.test(text)) {
    return {
      ok: false,
      ms,
      limited: false,
      retryable: false,
      text: 'The reply named a research source, which this app does not show. No answer was shown. Tap Ask to try again.',
    };
  }
  return { ok: true, ms, limited: false, retryable: false, text };
}
