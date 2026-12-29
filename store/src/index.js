const SERVICES = ['Design / تصميم','SA-MP Scripting','Discord Bot','Website','Discord Server Setup','SA-MP Dev Mods','Discord Nitro / Boosts'];
const json = (d, status = 200) => Response.json(d, { status, headers: { 'cache-control': 'no-store' } });
const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/config' && req.method === 'GET')
      return json(await env.DB.get('settings', 'json') || {});
    if (pathname === '/api/gallery' && req.method === 'GET')
      return json(await env.DB.get('gallery', 'json') || []);
    if (pathname.startsWith('/api/img/') && req.method === 'GET') {
      const id = pathname.slice(9);
      if (!/^[a-z0-9-]{8,60}$/.test(id)) return new Response('Not found', { status: 404 });
      const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(await env.DB.get('img:' + id) || '');
      if (!m) return new Response('Not found', { status: 404 });
      const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Response(bytes, { headers: { 'content-type': m[1], 'cache-control': 'public, max-age=31536000, immutable' } });
    }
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
