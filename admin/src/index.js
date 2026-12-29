const enc = new TextEncoder();
const json = (d, status = 200, headers = {}) => Response.json(d, { status, headers: { 'cache-control': 'no-store', ...headers } });
async function sign(value, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(value)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const cookie = (v, age) => `s=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, method = req.method;
    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const secret = env.ADMIN_PASSWORD;
    if (!secret) return json({ error: 'ADMIN_PASSWORD not set' }, 500);
    const origin = req.headers.get('origin');
    if (method !== 'GET' && origin && origin !== url.origin) return json({ error: 'origin' }, 403);

    if (path === '/api/login' && method === 'POST') {
      const key = 'rl:login:' + (req.headers.get('cf-connecting-ip') || 'local');
      const tries = Number(await env.DB.get(key)) || 0;
      if (tries >= 5) return json({ error: 'limit' }, 429);
      const b = await req.json().catch(() => null);
      if (!same(await sign(String(b?.password ?? ''), secret), await sign(secret, secret))) {
        await env.DB.put(key, String(tries + 1), { expirationTtl: 600 });
        return json({ error: 'password' }, 401);
      }
      const exp = String(Date.now() + 8 * 3600e3);
      return json({ ok: true }, 200, { 'set-cookie': cookie(`${exp}.${await sign(exp, secret)}`, 8 * 3600) });
    }

    const [exp = '', mac = ''] = (req.headers.get('cookie')?.match(/(?:^|; )s=([^;]+)/)?.[1] || '').split('.');
    if (!(Number(exp) > Date.now() && same(mac, await sign(exp, secret)))) return json({ error: 'auth' }, 401);

    if (path === '/api/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
    if (path === '/api/orders' && method === 'GET') {
      // أحدث 200 طلب: المفاتيح مرتبة حسب الوقت
      let keys = [], cursor;
      do {
        const page = await env.DB.list({ prefix: 'order:', cursor });
        keys.push(...page.keys.map(k => k.name));
        cursor = page.list_complete ? null : page.cursor;
      } while (cursor);
      const orders = await Promise.all(keys.slice(-200).reverse().map(async id => ({ ...await env.DB.get(id, 'json'), id })));
      return json(orders.filter(o => o.name));
    }
    if (path === '/api/settings' && method === 'GET') return json(await env.DB.get('settings', 'json') || {});
    const b = await req.json().catch(() => null);
    if (path === '/api/settings' && method === 'PUT') {
      const contact = String(b?.contact ?? '').trim().slice(0, 300), notice = String(b?.notice ?? '').trim().slice(0, 300);
      if (contact && !/^https:\/\/\S+$/.test(contact)) return json({ error: 'contact' }, 400);
      await env.DB.put('settings', JSON.stringify({ contact, notice }));
      return json({ ok: true });
    }
    if (path === '/api/order' && ['PATCH', 'DELETE'].includes(method)) {
      const id = String(b?.id ?? '');
      const order = id.startsWith('order:') && await env.DB.get(id, 'json');
      if (!order) return json({ error: 'missing' }, 404);
      if (method === 'DELETE') await env.DB.delete(id);
      else if (['new', 'doing', 'done'].includes(b.status)) await env.DB.put(id, JSON.stringify({ ...order, status: b.status }));
      else return json({ error: 'status' }, 400);
      return json({ ok: true });
    }
    return json({ error: 'missing' }, 404);
  }
};
