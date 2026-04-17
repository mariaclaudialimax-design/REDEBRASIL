function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function isAuthorized(request, env) {
  const expected = String(env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '').trim();
  if (!expected) return true;
  const provided = String(request.headers.get('x-internal-token') || request.headers.get('x-cron-secret') || '').trim();
  return provided === expected;
}

function normalizeTarget(urlValue) {
  const raw = String(urlValue || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (!/^https?:$/.test(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    if (!isAuthorized(request, env)) {
      return json({ ok: false, error: 'unauthorized' }, 401);
    }

    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return json({ ok: true, worker: 'redebrasil-magalu-browser' });
    }

    if (url.pathname !== '/render') {
      return json({ ok: false, error: 'not_found' }, 404);
    }

    const target = normalizeTarget(url.searchParams.get('url'));
    if (!target) {
      return json({ ok: false, error: 'invalid_url' }, 400);
    }

    let browser;
    try {
      browser = await env.BROWSER.launch({
        keep_alive: 60000,
      });
      const page = await browser.newPage();
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
      await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(1500);

      const payload = await page.evaluate(() => {
        const title = document.title || '';
        const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null;
        const description = document.querySelector('meta[name="description"]')?.getAttribute('content') || null;
        const html = document.documentElement?.outerHTML || '';
        return {
          title,
          canonical,
          description,
          html,
          html_length: html.length,
        };
      });

      return json({
        ok: true,
        source: target,
        fetched_at: new Date().toISOString(),
        ...payload,
      });
    } catch (error) {
      return json({ ok: false, error: String(error?.message || error) }, 500);
    } finally {
      if (browser) {
        try {
          await browser.close();
        } catch {
          // ignore close failures
        }
      }
    }
  },
};
