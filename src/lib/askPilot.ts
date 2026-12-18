export const MAX_QUESTION_LENGTH = 400;
const ASK_URL = '/api/ask';

export async function checkPilot(signal: AbortSignal): Promise<boolean> {
  const response = await fetch(ASK_URL, {
    cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
  });
  if (!response.ok) throw new Error('Could not check Ask Pilot');
  const status = await response.json();
  if (typeof status?.ready !== 'boolean') throw new Error('Invalid Ask Pilot status');
  return status.ready;
}

const failures = ['setup', 'busy', 'rate', 'timeout', 'unavailable', 'empty', 'blocked'] as const;
type Failure = (typeof failures)[number];
export type AskResult = { ok: true; text: string; ms?: number; modelLabel?: string } | { ok: false; reason: Failure };

export async function askPilot(prompt: string, signal: AbortSignal): Promise<AskResult> {
  const timeout = AbortSignal.timeout(27_000);
  try {
    const response = await fetch(ASK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }), cache: 'no-store',
      signal: AbortSignal.any([signal, timeout]),
    });
    const data = await response.json().catch(() => null);
    if (timeout.aborted) return { ok: false, reason: 'timeout' };
    if (!response.ok) {
      if (response.status === 429) return { ok: false, reason: 'rate' };
      const reason = failures.find((value) => value === data?.reason) ?? 'unavailable';
      return { ok: false, reason };
    }
    if (typeof data?.text !== 'string' || !data.text.trim()) return { ok: false, reason: 'empty' };
    return {
      ok: true,
      text: data.text,
      ms: typeof data.ms === 'number' && Number.isFinite(data.ms) && data.ms >= 0 ? data.ms : undefined,
      modelLabel: data.model === '@cf/google/gemma-4-26b-a4b-it' ? 'Gemma 4' : undefined,
    };
  } catch {
    return { ok: false, reason: timeout.aborted ? 'timeout' : 'unavailable' };
  }
}
