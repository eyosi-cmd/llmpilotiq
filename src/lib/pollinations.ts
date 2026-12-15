export const POLLINATIONS_BASE = 'https://text.pollinations.ai';
export const POLLINATIONS_MODEL = 'openai-fast';

/** Fallback wait when the provider's 402 body gives no wait time. */
export const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 45;

export interface ModelEntry {
  name: string;
  tier?: string;
}

/**
 * Live is true only when "openai-fast" is actually present in the
 * provider's /models list. Anything else is offline, never assumed live.
 */
export async function checkLive(signal: AbortSignal): Promise<boolean> {
  const res = await fetch(`${POLLINATIONS_BASE}/models`, { signal });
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
  // POST chat-completions, not GET prompt-in-URL. Provider alias bug
  // 2026-12-14: model "openai-fast" (and "openai") intermittently
  // return HTTP 400 'Invalid model or alias: "openai/gpt-6-luna:classic"',
  // and it varies by network. Sequence: direct (user's network, own
  // rate-limit bucket) -> same-origin proxy api/ask.js (Vercel network)
  // -> direct again. 402/429 pass through for the caller's countdown.
  const direct = async (): Promise<Response | null> => {
    let r: Response | null = null;
    for (const model of ['gpt-oss', 'ovh-reasoning', POLLINATIONS_MODEL]) {
      r = await fetch(`${POLLINATIONS_BASE}/openai`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 500,
        }),
      }).catch(() => null);
      if (!r || r.status !== 400) return r;
      await r.text().catch(() => '');
    }
    return r;
  };
  const viaProxy = async (): Promise<Response | null> =>
    fetch('/api/ask', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    }).catch(() => null);

  let res = await direct();
  if (!res || res.status === 400) {
    if (res) await res.text().catch(() => '');
    const proxied = await viaProxy();
    if (proxied && proxied.status !== 404) res = proxied;
  }
  if (!res || res.status === 400) {
    if (res) await res.text().catch(() => '');
    await new Promise((resolve) => setTimeout(resolve, 4000));
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    res = (await direct()) ?? res;
  }
  if (!res) throw new Error('No response from model provider');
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
  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[];
  } | null;
  const text = (data?.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    return {
      ok: false,
      ms,
      limited: false,
      retryable: false,
      text: 'The model returned an empty reply. No answer was faked.',
    };
  }
  return { ok: true, ms, limited: false, retryable: false, text };
}
