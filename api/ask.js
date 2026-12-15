// Server-side proxy for Ask Pilot.
// Why: Pollinations' anonymous alias mapping returns HTTP 400
// ('Invalid model or alias: "openai/gpt-6-luna:classic"') from some
// networks (seen on mobile carrier IPs, 2026-12-14) while the same
// request works from other networks. Routing through Vercel changes
// the source network and keeps the browser request same-origin.
export const config = { maxDuration: 60 };

const MODELS = ['gpt-oss', 'ovh-reasoning', 'openai-fast'];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' });
    return;
  }
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
  if (!prompt || prompt.length > 4000) {
    res.status(400).json({ error: 'prompt required (max 4000 chars)' });
    return;
  }
  let lastStatus = 502;
  let lastBody = '';
  for (let round = 0; round < 2; round += 1) {
    if (round > 0) await new Promise((r) => setTimeout(r, 3000));
    for (const model of MODELS) {
      try {
        const upstream = await fetch('https://text.pollinations.ai/openai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 500,
          }),
        });
        lastStatus = upstream.status;
        lastBody = await upstream.text();
        if (upstream.status !== 400) {
          res.status(upstream.status);
          res.setHeader('Content-Type', 'application/json');
          res.send(lastBody);
          return;
        }
      } catch {
        lastStatus = 502;
        lastBody = JSON.stringify({ error: 'upstream unreachable' });
      }
    }
  }
  res.status(lastStatus);
  res.setHeader('Content-Type', 'application/json');
  res.send(lastBody);
}
