
import { parseAllowedAwinAdvertisers } from './_awin.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

async function fetchJoinedProgrammes({ awinToken, publisherId }) {
  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/programmes?relationship=joined`, {
    headers: { Authorization: `Bearer ${awinToken}` },
  });
  if (!response.ok) throw new Error(`Falha AWIN API (${response.status})`);
  return await response.json().catch(() => []);
}

function buildQuarantineState(guard) {
  if (!guard?.last_run || Number(guard?.current_page || 0) < 2) {
    return { active: false, failures: Number(guard?.current_page || 0), until: null, reason: null };
  }
  const untilMs = new Date(guard.last_run).getTime() + Number(guard.interval_min || 0) * 60 * 1000;
  return { active: Date.now() < untilMs, failures: Number(guard.current_page || 0), until: new Date(untilMs).toISOString(), reason: null };
}

export async function onRequestGet(context) {
  const { env } = context;
  const db = env.DB;
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const feedUrl = String(env.AWIN_MASTER_FEED_LIST_URL || '').trim();

  if (!db || !awinToken || !publisherId || !feedUrl) return jsonResponse({ error: 'Configuração incompleta.' }, 500);

  try {
    const [programmes, feedRows] = await Promise.all([
      fetchJoinedProgrammes({ awinToken, publisherId }),
      fetchAwinFeedList(feedUrl),
    ]);

    const allowed = parseAllowedAwinAdvertisers(env.AWIN_ALLOWED_ADVERTISERS);
    const joinedIds = new Set(programmes.map(p => Number(p.id)));
    const groupedFeeds = new Map();
    feedRows.forEach(f => {
      if (!groupedFeeds.has(f.advertiserId)) groupedFeeds.set(f.advertiserId, []);
      groupedFeeds.get(f.advertiserId).push(f);
    });

    const guardIds = Object.keys(allowed).map(id => `awin_adv_${id}`);
    const placeholders = guardIds.map(() => '?').join(', ');
    const { results: guards } = await db.prepare(`SELECT id, interval_min, current_page, last_run FROM automation_settings WHERE id IN (${placeholders})`).bind(...guardIds).all();
    const guardMap = new Map((guards || []).map(g => [g.id, g]));

    const advertisers = Object.entries(allowed).map(([id, info]) => ({ id: Number(id), ...info }))
      .filter(e => joinedIds.has(e.id))
      .map(e => {
        const feeds = groupedFeeds.get(e.id) || [];
        const preferred = [...feeds].sort((a, b) => scoreFeed(b) - scoreFeed(a))[0] || null;
        const guard = guardMap.get(`awin_adv_${e.id}`) || null;

        return {
          advertiser_id: e.id,
          advertiser_name: e.name,
          platform: e.platform,
          joined: true,
          quarantine: buildQuarantineState(guard),
          feed_count: feeds.length,
          preferred_feed: preferred ? {
            format: preferred.datafeedFormat,
            last_imported: preferred.lastImported,
            product_count: preferred.productCount,
            feed_id: preferred.feedId
          } : null
        };
      });

    return jsonResponse({ success: true, advertisers });
  } catch (e) {
    return jsonResponse({ error: e.message }, 500);
  }
}

async function fetchAwinFeedList(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Falha ao baixar lista de feeds.');
    const text = await res.text();
    const rows = parseCsvRows(text);
    if (rows.length < 2) return [];
    const header = rows[0].map(h => String(h).toLowerCase().replace(/[^a-z0-9]+/g, '_').trim());
    const idxId = header.indexOf('advertiser_id');
    const idxFmt = header.indexOf('datafeed_format');
    const idxCnt = header.indexOf('no_of_products');
    const idxLast = header.indexOf('last_imported');
    const idxFeedId = header.indexOf('feed_id');

    return rows.slice(1).map(r => ({
        advertiserId: Number(r[idxId >= 0 ? idxId : 0]),
        datafeedFormat: r[idxFmt] || '',
        productCount: r[idxCnt] || '',
        lastImported: r[idxLast] || '',
        feedId: r[idxFeedId] || ''
    })).filter(e => !isNaN(e.advertiserId));
}

function scoreFeed(f) {
    let s = 0;
    if (String(f.datafeedFormat).toLowerCase().includes('google')) s += 100;
    s += Math.floor(Date.parse(f.lastImported || '0') / 100000);
    return s;
}

function parseCsvRows(csv) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < csv.length; i++) {
        const c = csv[i], n = csv[i+1];
        if (c === '"') { if (q && n === '"') { cell += '"'; i++; } else q = !q; }
        else if (c === ',' && !q) { row.push(cell.trim()); cell = ''; }
        else if ((c === '\n' || c === '\r') && !q) {
            if (c === '\r' && n === '\n') i++;
            row.push(cell.trim()); rows.push(row); row = []; cell = '';
        } else cell += c;
    }
    if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows;
}
