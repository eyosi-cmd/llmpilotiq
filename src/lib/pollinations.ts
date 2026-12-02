export const POLLINATIONS_BASE = 'https://text.pollinations.ai';
export const POLLINATIONS_MODEL = 'openai-fast';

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
}

/** Ask the free model. No API key. Returns a clear limit message on 429. */
export async function askPilot(prompt: string, signal: AbortSignal): Promise<AskResult> {
  const started = performance.now();
  const url = `${POLLINATIONS_BASE}/${encodeURIComponent(prompt)}?model=${POLLINATIONS_MODEL}`;
  const res = await fetch(url, { signal });
  const ms = Math.round(performance.now() - started);
  if (res.status === 429) {
    return {
      ok: false,
      ms,
      limited: true,
      text: 'The free Pollinations tier hit its daily limit (HTTP 429). No answer was faked. Try again later, or retry with a shorter prompt.',
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      ms,
      limited: false,
      text: `The free model returned HTTP ${res.status}. No answer was faked. Check your connection and try again.`,
    };
  }
  const text = (await res.text()).trim();
  if (!text) {
    return { ok: false, ms, limited: false, text: 'The free model returned an empty reply. No answer was faked.' };
  }
  return { ok: true, ms, limited: false, text };
}
