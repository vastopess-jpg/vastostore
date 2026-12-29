const enc = new TextEncoder();
const json = (d, status = 200, headers = {}) => Response.json(d, { status, headers: { 'cache-control': 'no-store', ...headers } });
async function sign(value, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(value)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const THEMES = ['christmas','winter','halloween','eid_adha','eid_fitr','ramadan','spring','newyear','valentine'];
const FONTS = ['Alexandria','Cairo','Tajawal','Almarai','Changa','Reem Kufi','Amiri','Lalezar'];
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const httpsUrl = v => /^https:\/\/[^\s"'<>]+$/.test(v);
function cleanSettings(b) {
  if (!b || typeof b !== 'object') return 'invalid';
  const out = { theme: THEMES.includes(b.theme) ? b.theme : '', themeColors: b.themeColors !== false, cursor: b.cursor !== false,
    notice: str(b.notice, 300), font: FONTS.includes(b.font) ? b.font : '', colors: {}, texts: {}, contacts: {} };
  for (const k of ['c','b','v','m','t','mu','bg']) { const v = str(b.colors?.[k], 9); if (/^#[0-9a-fA-F]{3,8}$/.test(v)) out.colors[k] = v; }
  for (const [k, o] of Object.entries(b.texts || {})) {
    if (!/^t\d{1,3}$/.test(k)) continue;
    const ar = str(o?.ar, 600), en = str(o?.en, 600);
    if (ar || en) out.texts[k] = { ar, en };
  }
  const c = b.contacts || {};
  const wa = str(c.whatsapp, 20).replace(/[\s-]/g, ''); if (wa) { if (!/^\+?\d{6,16}$/.test(wa)) return 'whatsapp'; out.contacts.whatsapp = wa; }
  const gm = str(c.gmail, 100); if (gm) { if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(gm)) return 'gmail'; out.contacts.gmail = gm; }
  for (const k of ['discord','telegram','tiktok','instagram','youtube','twitter']) {
    const v = str(c[k], 300); if (v) { if (!httpsUrl(v)) return k; out.contacts[k] = v; }
  }
  return out;
}
function cleanGallery(items) {
  if (!Array.isArray(items) || items.length > 60) return null;
  const out = [];
  for (const w of items) {
    const src = str(w?.src, 100);
    if (!/^\/(?:img\/[\w.-]+|api\/img\/[a-z0-9-]{8,60})$/.test(src)) return null;
    out.push({ src, ar: str(w.ar, 80), en: str(w.en, 80), price: str(w.price, 30), descAr: str(w.descAr, 300), descEn: str(w.descEn, 300),
      size: w.size === 'big' ? 'big' : 'small', dl: w.dl === true });
  }
  return out;
}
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
    if (path === '/api/gallery' && method === 'GET') return json(await env.DB.get('gallery', 'json') || []);
    const b = await req.json().catch(() => null);
    if (path === '/api/settings' && method === 'PUT') {
      const s = cleanSettings(b);
      if (typeof s === 'string') return json({ error: s }, 400);
      await env.DB.put('settings', JSON.stringify(s));
      return json({ ok: true });
    }
    if (path === '/api/gallery' && method === 'PUT') {
      const g = cleanGallery(b?.items);
      if (!g) return json({ error: 'gallery' }, 400);
      await env.DB.put('gallery', JSON.stringify(g));
      return json({ ok: true });
    }
    if (path === '/api/upload' && method === 'POST') {
      const d = String(b?.data ?? '');
      if (d.length > 6e6 || !/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(d)) return json({ error: 'image' }, 400);
      const id = crypto.randomUUID();
      await env.DB.put('img:' + id, d);
      return json({ ok: true, src: '/api/img/' + id });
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
