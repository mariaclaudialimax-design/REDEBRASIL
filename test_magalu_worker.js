export default {
  async fetch(request, env, ctx) {
    const STORE_URL = 'https://www.magazinevoce.com.br/magazineredebrasiloferta/celulares-e-smartphones/l/te/';
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7'
    };
    try {
      const response = await fetch(STORE_URL, { headers, redirect: 'follow' });
      const text = await response.text();
      return new Response(JSON.stringify({ status: response.status, bytes: text.length, html: text.slice(0, 200) }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }));
    }
  }
};
