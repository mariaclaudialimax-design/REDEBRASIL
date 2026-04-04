import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { parseAllowedAwinAdvertisers } from './_awin.js';

export async function onRequestGet(context) {
  const { env } = context;

  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const masterFeedListUrl = String(env.AWIN_MASTER_FEED_LIST_URL || '').trim();

  if (!awinToken || !publisherId || !masterFeedListUrl) {
    return jsonResponse({ error: 'Configuracao AWIN incompleta.' }, 500);
  }

  try {
    const [programmes, feedRows] = await Promise.all([
      fetchJoinedProgrammes({ awinToken, publisherId }),
      fetchAwinFeedList(masterFeedListUrl),
    ]);

    const allowedAdvertisers = parseAllowedAwinAdvertisers(env.AWIN_ALLOWED_ADVERTISERS);
    const joinedIds = new Set(programmes.map((entry) => Number(entry.id)).filter(Number.isFinite));
    const groupedFeeds = new Map();

    for (const feed of feedRows) {
      if (!groupedFeeds.has(feed.advertiserId)) {
        groupedFeeds.set(feed.advertiserId, []);
      }
      groupedFeeds.get(feed.advertiserId).push(feed);
    }

    const guardIds = Object.keys(allowedAdvertisers).map((id) => `awin_adv_${id}`);
    const { data: guardRows } = await createSettingsClient(env)
      .from('automation_settings')
      .select('id,interval_min,current_page,last_run,categories')
      .in('id', guardIds);

    const guardMap = new Map((guardRows || []).map((row) => [row.id, row]));

    const advertisers = Object.entries(allowedAdvertisers)
      .map(([id, info]) => ({ id: Number(id), ...info }))
      .filter((entry) => joinedIds.has(entry.id))
      .map((entry) => {
        const feeds = groupedFeeds.get(entry.id) || [];
        const preferredFeed = [...feeds].sort((a, b) => scoreFeed(b) - scoreFeed(a))[0] || null;
        const ingestionMode = resolveIngestionMode(preferredFeed);
        const guard = guardMap.get(`awin_adv_${entry.id}`) || null;

        return {
          advertiser_id: entry.id,
          advertiser_name: entry.name,
          platform: entry.platform,
          default_category: entry.defaultCategory,
          joined: true,
          ingestion_mode: ingestionMode,
          quarantine: buildQuarantineState(guard),
          feed_count: feeds.length,
          preferred_feed: preferredFeed ? {
            format: preferredFeed.datafeedFormat || null,
            language: preferredFeed.language || null,
            region: preferredFeed.primaryRegion || null,
            vertical: preferredFeed.vertical || null,
            last_imported: preferredFeed.lastImported || null,
            product_count: preferredFeed.productCount || null,
            feed_id: preferredFeed.feedId || null,
            feed_name: preferredFeed.feedName || null,
          } : null,
        };
      });

    return jsonResponse({ success: true, advertisers });
  } catch (error) {
    return jsonResponse({ error: error.message || 'Falha ao carregar diagnostico AWIN.' }, 500);
  }
}

async function fetchJoinedProgrammes({ awinToken, publisherId }) {
  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/programmes?relationship=joined`, {
    headers: { Authorization: `Bearer ${awinToken}` },
  });

  if (!response.ok) {
    throw new Error(`Falha ao buscar programas AWIN (${response.status})`);
  }

  const payload = await response.json();
  return Array.isArray(payload) ? payload : [];
}

function createSettingsClient(env) {
  return createSupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
}

function buildQuarantineState(guard) {
  if (!guard?.last_run || Number(guard?.current_page || 0) < 2) {
    return {
      active: false,
      failures: Number(guard?.current_page || 0),
      until: null,
      reason: Array.isArray(guard?.categories) ? guard.categories[0] || null : null,
    };
  }

  const untilMs = new Date(guard.last_run).getTime() + Number(guard.interval_min || 0) * 60 * 1000;
  return {
    active: Date.now() < untilMs,
    failures: Number(guard.current_page || 0),
    until: new Date(untilMs).toISOString(),
    reason: Array.isArray(guard?.categories) ? guard.categories[0] || null : null,
  };
}

async function fetchAwinFeedList(feedListUrl) {
  const response = await fetch(feedListUrl);
  if (!response.ok) {
    throw new Error(`Falha ao baixar feed list AWIN (${response.status})`);
  }

  const csvText = await response.text();
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const [header, ...dataRows] = rows;
  const normalizedHeaders = (header || []).map(normalizeHeader);
  const advertiserIdIndex = findHeaderIndex(normalizedHeaders, ['advertiser_id', 'merchant_id']);
  const regionIndex = findHeaderIndex(normalizedHeaders, ['primary_region', 'region', 'country']);
  const membershipIndex = findHeaderIndex(normalizedHeaders, ['membership_status', 'membership', 'relationship']);
  const formatIndex = findHeaderIndex(normalizedHeaders, ['datafeed_format', 'format']);
  const feedIdIndex = findHeaderIndex(normalizedHeaders, ['feed_id', 'feedid']);
  const feedNameIndex = findHeaderIndex(normalizedHeaders, ['feed_name', 'feedname']);
  const languageIndex = findHeaderIndex(normalizedHeaders, ['language']);
  const verticalIndex = findHeaderIndex(normalizedHeaders, ['vertical', 'sector']);
  const lastImportedIndex = findHeaderIndex(normalizedHeaders, ['last_imported', 'last_imported_at', 'last_import']);
  const productCountIndex = findHeaderIndex(normalizedHeaders, ['no_of_products', 'product_count', 'products']);

  return dataRows
    .map((row) => ({
      advertiserId: Number(safeCell(row, advertiserIdIndex >= 0 ? advertiserIdIndex : 0)),
      primaryRegion: safeCell(row, regionIndex),
      membershipStatus: safeCell(row, membershipIndex),
      datafeedFormat: safeCell(row, formatIndex),
      feedId: safeCell(row, feedIdIndex),
      feedName: safeCell(row, feedNameIndex),
      language: safeCell(row, languageIndex),
      vertical: safeCell(row, verticalIndex),
      lastImported: safeCell(row, lastImportedIndex),
      productCount: safeCell(row, productCountIndex),
    }))
    .filter((entry) => Number.isFinite(entry.advertiserId));
}

function resolveIngestionMode(feed) {
  const format = String(feed?.datafeedFormat || '').toLowerCase();
  if (format.includes('google')) return 'enhanced_api';
  if (feed) return 'classic_feed';
  return 'unavailable';
}

function scoreFeed(feed) {
  const membership = String(feed?.membershipStatus || '').toLowerCase();
  const format = String(feed?.datafeedFormat || '').toLowerCase();
  const language = String(feed?.language || '').toLowerCase();
  const importedAt = Date.parse(feed?.lastImported || '') || 0;

  let score = 0;
  if (membership.includes('active') || membership.includes('joined')) score += 1000;
  if (format.includes('google')) score += 150;
  if (language.includes('portugu')) score += 100;
  score += Math.floor(importedAt / 1000);
  return score;
}

function parseCsvRows(rawCsv) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i += 1) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
      continue;
    }

    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row.map(unquoteCsv));
      row = [];
      cell = '';
      continue;
    }

    cell += ch;
  }

  if (cell.length || row.length) {
    row.push(cell.trim());
    rows.push(row.map(unquoteCsv));
  }

  return rows.filter((parsedRow) => parsedRow.some((value) => String(value || '').trim().length));
}

function unquoteCsv(value) {
  const input = String(value || '').trim();
  if (input.startsWith('"') && input.endsWith('"')) {
    return input.slice(1, -1).replace(/""/g, '"').trim();
  }
  return input;
}

function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function findHeaderIndex(headers, candidates) {
  for (const candidate of candidates) {
    const index = headers.indexOf(candidate);
    if (index >= 0) return index;
  }
  return -1;
}

function safeCell(row, index) {
  if (index < 0 || index >= row.length) return '';
  return String(row[index] || '').trim();
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
