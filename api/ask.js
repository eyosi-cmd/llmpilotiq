import { PILOT_SYSTEM_PROMPT } from '../shared/pilot-prompt.js';

const FREE_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_PROMPT = 1800;
const SERVER_TIMEOUT_MS = 24_000;
const CODES = { setup: 503, busy: 503, rate: 429, timeout: 504, unavailable: 502, empty: 502, blocked: 422 };

function getConfig() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_WORKERS_AI_TOKEN?.trim();
  // Only enable after confirming this particular Cloudflare account uses Workers Free.
  if (process.env.CLOUDFLARE_WORKERS_FREE_CONFIRMED !== '1' || !/^[a-f0-9]{32}$/i.test(account ?? '') || !token) return null;
  return { account, token };
}

function classify(upstream, data) {
  const codes = [data?.error?.code, ...(Array.isArray(data?.errors) ? data.errors.map((e) => e?.code) : [])].map(Number);
  const reply = data?.choices?.[0];
  if (upstream.status === 422 || reply?.finish_reason === 'content_filter') return { reason: 'blocked' };
  if ([401, 402, 403].includes(upstream.status)) return { reason: 'setup' };
  if (codes.includes(3036)) return { reason: 'rate' };
  if (codes.includes(3040)) return { reason: 'busy' };
  if (codes.includes(3007) || [408, 504].includes(upstream.status)) return { reason: 'timeout' };
  if (upstream.status === 429) return { reason: 'rate' };
  if ([404, 503].includes(upstream.status)) return { reason: 'busy' };
  if (!upstream.ok || data?.error || data?.success === false || reply?.error || reply?.finish_reason === 'error') return { reason: 'unavailable' };
  const value = reply?.message?.content;
  const text = typeof value === 'string' ? value.trim() : '';
  return text && reply?.finish_reason !== 'length' ? { text } : { reason: 'empty' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const config = getConfig();
  if (req.method === 'GET') return res.status(200).json({ ready: Boolean(config) });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ reason: 'unavailable' });
  }
  const origin = req.headers.origin;
  const allowedOrigin = origin === `https://${req.headers.host}` || (!process.env.VERCEL && origin === `http://${req.headers.host}`);
  if (req.headers['sec-fetch-site'] === 'cross-site' || !allowedOrigin) return res.status(403).json({ reason: 'unavailable' });
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return res.status(415).json({ reason: 'unavailable' });
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt || Object.keys(req.body).length !== 1 || prompt.length > MAX_PROMPT) return res.status(400).json({ reason: 'unavailable' });
  if (!config) return res.status(503).json({ reason: 'setup' });

  const stopped = new AbortController();
  const timeout = AbortSignal.timeout(SERVER_TIMEOUT_MS);
  const onClose = () => { if (!res.writableEnded) stopped.abort(); };
  res.once('close', onClose);
  try {
    const started = performance.now();
    const upstream = await fetch(`https://api.cloudflare.com/client/v4/accounts/${config.account}/ai/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
      body: JSON.stringify({
        model: FREE_MODEL,
        messages: [{ role: 'system', content: PILOT_SYSTEM_PROMPT }, { role: 'user', content: prompt }],
        max_completion_tokens: 640,
        chat_template_kwargs: { enable_thinking: false },
        store: false,
        stream: false,
      }),
      signal: AbortSignal.any([stopped.signal, timeout]),
    });
    const data = await upstream.json().catch(() => null);
    if (stopped.signal.aborted) return;
    if (timeout.aborted) return res.status(CODES.timeout).json({ reason: 'timeout' });
    const result = classify(upstream, data);
    return result.text
      ? res.status(200).json({ text: result.text, ms: performance.now() - started, model: FREE_MODEL })
      : res.status(CODES[result.reason]).json({ reason: result.reason });
  } catch {
    if (stopped.signal.aborted) return;
    const reason = timeout.aborted ? 'timeout' : 'unavailable';
    return res.status(CODES[reason]).json({ reason });
  } finally {
    res.off('close', onClose);
  }
}
