const SERVICES = ['Design / تصميم','SA-MP Scripting','Discord Bot','Website','Discord Server Setup','SA-MP Dev Mods','Discord Nitro / Boosts'];
const json = (d, status = 200) => Response.json(d, { status, headers: { 'cache-control': 'no-store' } });
const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/config' && req.method === 'GET')
      return json(await env.DB.get('settings', 'json') || {});
    if (pathname === '/api/order' && req.method === 'POST') {
      const key = 'rl:order:' + (req.headers.get('cf-connecting-ip') || 'local');
      const count = Number(await env.DB.get(key)) || 0;
      if (count >= 5) return json({ error: 'limit' }, 429);
      const b = await req.json().catch(() => null);
      const name = text(b?.name, 80), details = text(b?.details, 2000), service = b?.service;
      if (!name || !details || !SERVICES.includes(service)) return json({ error: 'invalid' }, 400);
      await env.DB.put(key, String(count + 1), { expirationTtl: 600 });
      const now = Date.now();
      await env.DB.put(`order:${now}-${crypto.randomUUID()}`,
        JSON.stringify({ name, service, details, status: 'new', date: now }));
      return json({ ok: true });
    }
    return new Response('Not found', { status: 404 });
  }
};
