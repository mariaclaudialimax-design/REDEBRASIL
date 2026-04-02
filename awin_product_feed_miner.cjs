const { createClient } = require('@supabase/supabase-js');
const readline = require('readline');
const zlib = require('zlib');
const { Readable } = require('stream');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

// Configure no .env: AWIN_MASTER_FEED_LIST_URL
const MASTER_FEED_LIST_URL = process.env.AWIN_MASTER_FEED_LIST_URL || 'COLE_O_LINK_DO_PRINT_AQUI';

const knownCategories = {
  '17648': { name: 'C&A', category: 'Moda e Acessórios' },
  '124204': { name: "Sam's Club", category: 'Alimentos e Bebidas' },
};

async function getDecompressedStream(res) {
  const contentEncoding = res.headers.get('content-encoding');
  const contentType = res.headers.get('content-type');
  const stream = Readable.fromWeb(res.body);

  if (contentEncoding === 'gzip' || contentType === 'application/x-gzip' || contentType === 'application/gzip') {
    return stream.pipe(zlib.createGunzip());
  }
  return stream;
}

async function fetchFeedList() {
  console.log('Buscando a Lista Geral de Feeds da Awin...');
  try {
    const res = await fetch(MASTER_FEED_LIST_URL);
    if (!res.ok) throw new Error(`Falha ao obter lista (Status ${res.status})`);

    const stream = await getDecompressedStream(res);
    const rl = readline.createInterface({
      input: stream,
      crlfDelay: Infinity,
    });

    const urlsToProcess = [];
    let rCount = 0;

    for await (const line of rl) {
      if (rCount === 0) {
        rCount += 1;
        continue;
      }

      const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
      if (cols.length < 3) continue;

      const advId = cols[0]?.replace(/"/g, '');
      const downloadUrl = cols.find((c) => c && c.replace(/"/g, '').startsWith('http'))?.replace(/"/g, '');

      if (knownCategories[advId] && downloadUrl) {
        urlsToProcess.push({ advId, downloadUrl });
      }
    }

    return urlsToProcess;
  } catch (err) {
    console.error('Erro na leitura do Feed List:', err.message);
    return [];
  }
}

async function insertBatch(products, advInfo, label = 'Lote') {
  if (!products.length) return 0;

  try {
    const links = products.map((b) => b.product_link);
    const { data: existing } = await supabase.from('products').select('product_link').in('product_link', links);

    const existingSet = new Set(existing?.map((e) => e.product_link) || []);
    const novos = products.filter((b) => !existingSet.has(b.product_link));

    if (!novos.length) return 0;

    const { error } = await supabase.from('products').insert(novos);
    if (error) {
      console.error(`Erro no ${label}:`, error.message);
      return 0;
    }

    console.log(`[Banco] ${label} ${advInfo.name}: ${novos.length} produtos inseridos.`);
    return novos.length;
  } catch (e) {
    console.error(`Falha no ${label} da ${advInfo.name}:`, e.message);
    return 0;
  }
}

async function processSingleFeed(advId, feedUrl) {
  const advInfo = knownCategories[advId];
  console.log(`\n[Iniciando] Baixando catálogo da ${advInfo.name}...`);
  console.log(`URL do Feed: ${feedUrl}`);

  try {
    const res = await fetch(feedUrl, {
      headers: { 'Accept-Encoding': 'gzip' },
    });

    if (!res.ok) {
      console.error(`Erro no feed ${advInfo.name}. (Status ${res.status})`);
      return;
    }

    const stream = await getDecompressedStream(res);
    const rl = readline.createInterface({
      input: stream,
      crlfDelay: Infinity,
    });

    let lineCount = 0;
    let productsToInsert = [];

    for await (const line of rl) {
      if (lineCount === 0) {
        lineCount += 1;
        continue;
      }

      const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
      if (cols.length < 5) continue;

      const name = cols[1]?.replace(/"/g, '');
      const priceStr = cols[2]?.replace(/"/g, '');
      const deepLink = cols[3]?.replace(/"/g, '');
      const imageUrl = cols[4]?.replace(/"/g, '');

      const price = parseFloat(priceStr);
      if (!name || !price || Number.isNaN(price) || !deepLink) continue;

      productsToInsert.push({
        name: name.substring(0, 150),
        price,
        old_price: Number((price * 1.2).toFixed(2)),
        affiliate_url: deepLink,
        product_link: deepLink,
        image_url: imageUrl,
        platform: advInfo.name,
        category: advInfo.category,
        description: 'Produto importado automaticamente via Catálogo Awin.',
      });

      if (productsToInsert.length >= 20) {
        const batch = [...productsToInsert];
        productsToInsert = [];
        await insertBatch(batch, advInfo, 'Lote');
      }

      lineCount += 1;
    }

    if (productsToInsert.length > 0) {
      await insertBatch(productsToInsert, advInfo, 'Lote final');
    }

    console.log(`[Sucesso] Catálogo da ${advInfo.name} finalizado! (Total processado: ${lineCount})`);
  } catch (err) {
    console.error(`Erro no processamento da ${advInfo.name}:`, err.message);
  }
}

async function startEngine() {
  if (MASTER_FEED_LIST_URL === 'COLE_O_LINK_DO_PRINT_AQUI') {
    console.error('ERRO FATAL: Você esqueceu de configurar AWIN_MASTER_FEED_LIST_URL no .env.');
    return;
  }

  const feeds = await fetchFeedList();
  if (feeds.length === 0) {
    console.log("Nenhum feed relevante (C&A ou Sam's Club) encontrado na lista e/ou link incorreto.");
    return;
  }

  console.log(`Encontrados ${feeds.length} catálogos na sua conta. Iniciando mineração sequencial...`);

  for (const feed of feeds) {
    await new Promise((r) => setTimeout(r, 2000));
    await processSingleFeed(feed.advId, feed.downloadUrl);
  }

  console.log('Operação global finalizada com sucesso.');
  process.exit(0);
}

startEngine();
