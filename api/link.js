// POST {url} -> reads a product page and returns what it can find (title, brand, image, price, color)
import { send, readBody } from '../lib/store.js';

const pick = (html, re) => { const m = re.exec(html); return m ? m[1].replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim() : ''; };
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const { url } = await readBody(req);
    let u; try { u = new URL(url); } catch { return send(res, 400, { error: 'That is not a link' }); }
    if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return send(res, 400, { error: 'That link cannot be fetched' });
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    if (!r.ok) return send(res, 502, { error: `The store answered ${r.status}. Add the piece by hand or from a photo.` });
    const html = (await r.text()).slice(0, 1500000);
    const out = {
      url: u.toString(),
      name: pick(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || pick(html, /<title[^>]*>([^<]+)/i),
      image: pick(html, /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)/i),
      brand: pick(html, /"brand"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)/i) || pick(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i),
      price: pick(html, /<meta[^>]+property=["'](?:product|og):price:amount["'][^>]+content=["']([^"']+)/i) || pick(html, /"price"\s*:\s*"?([\d.]+)/i),
      color: pick(html, /"color"\s*:\s*"([^"]+)/i),
    };
    if (out.image && out.image.startsWith('//')) out.image = 'https:' + out.image;
    send(res, 200, out);
  } catch (e) {
    send(res, 502, { error: 'Could not read that page. Add the piece by hand or from a photo.' });
  }
}
