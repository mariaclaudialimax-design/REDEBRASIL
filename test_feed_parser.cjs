const https = require('https');
require('dotenv').config();

async function testFeedParser() {
  const masterFeedListUrl = process.env.AWIN_MASTER_FEED_LIST_URL;

  console.log('Buscando feed list completa...');
  const feedRes = await fetch(masterFeedListUrl, {
    headers: { 'Accept-Encoding': 'gzip' }
  });

  const csvText = await feedRes.text();
  const lines = csvText.split('\n').filter(l => l.trim());

  console.log(`Total de linhas: ${lines.length}`);
  console.log(`Primeira linha: ${lines[0].substring(0, 100)}`);

  // CSV parser que lida com aspas corretamente
  function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const next = line[i + 1];

      if (char === '"') {
        if (inQuotes && next === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
        continue;
      }

      current += char;
    }

    result.push(current.trim());
    return result;
  }

  console.log('\nParseando todas as linhas...');
  const advertisers = new Map();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < 2) continue;

    const advId = cols[0]?.replace(/"/g, '').trim();
    const advName = cols[1]?.replace(/"/g, '').trim();
    const downloadUrl = cols.find(c => c && c.replace(/"/g, '').startsWith('http'))?.replace(/"/g, '').trim();

    if (advId && advName) {
      advertisers.set(Number(advId), {
        id: Number(advId),
        name: advName,
        url: downloadUrl || ''
      });
    }
  }

  console.log(`Total de anunciantes únicos: ${advertisers.size}`);

  // Procurar IDs específicos
  const targetIds = [17648, 17729, 124204];
  console.log('\nProcurando IDs alvo:');

  for (const id of targetIds) {
    const adv = advertisers.get(id);
    if (adv) {
      console.log(`✅ ${id}: ${adv.name}`);
      console.log(`   URL: ${adv.url.substring(0, 80)}...`);
    } else {
      console.log(`❌ ${id}: NÃO ENCONTRADO`);
    }
  }

  // Listar alguns exemplos
  console.log('\nAmostra de anunciantes parsing:');
  let count = 0;
  for (const [id, adv] of advertisers) {
    if (count++ < 10) {
      console.log(`  ${id}: ${adv.name}`);
    }
  }
}

testFeedParser().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
