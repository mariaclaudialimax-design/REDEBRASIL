require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

function resolveMagaluImageUrl(value) {
  const input = String(value || '').trim();
  if (!input) return '';
  return input.replace(/\/\d+x\d+\//i, '/800x800/');
}

function pickLargestAmazonDynamicImage(rawValue) {
  const input = String(rawValue || '').trim();
  if (!input) return '';

  try {
    const parsed = JSON.parse(input);
    let winner = '';
    let winnerArea = 0;
    for (const [url, dimensions] of Object.entries(parsed || {})) {
      const width = Number(Array.isArray(dimensions) ? dimensions[0] : 0);
      const height = Number(Array.isArray(dimensions) ? dimensions[1] : 0);
      const area = width * height;
      if (area > winnerArea && /^https?:\/\//i.test(url)) {
        winner = url;
        winnerArea = area;
      }
    }
    return winner;
  } catch (_error) {
    return '';
  }
}

async function extractAmazonImageUrl(productLink) {
  const response = await fetch(productLink, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
      Cookie: 'i18n-prefs=BRL; lc-acbbr=pt_BR;',
    },
  });

  const html = await response.text();
  const dynamicMatch = html.match(/data-a-dynamic-image="([^"]+)"/i);
  if (dynamicMatch?.[1]) {
    const decoded = dynamicMatch[1]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
    const dynamicUrl = pickLargestAmazonDynamicImage(decoded);
    if (dynamicUrl) return dynamicUrl;
  }

  const srcMatch = html.match(/<img[^>]+id="landingImage"[^>]+src="([^"]+)"/i);
  return srcMatch?.[1] || '';
}

async function extractMagaluImageUrl(productLink) {
  const response = await fetch(productLink, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36',
    },
  });

  const html = await response.text();
  const ogMatch = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
  return resolveMagaluImageUrl(ogMatch?.[1] || '');
}

async function main() {
  const since = new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString();
  const { data: products, error } = await supabase
    .from('products')
    .select('id,platform,name,image_url,product_link,created_at')
    .gte('created_at', since)
    .in('platform', ['amazon', 'Amazon', 'magalu', 'Magalu'])
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw error;

  let updated = 0;
  for (const product of products || []) {
    try {
      const platform = String(product.platform || '').toLowerCase();
      const betterImageUrl = platform.includes('amazon')
        ? await extractAmazonImageUrl(product.product_link)
        : await extractMagaluImageUrl(product.product_link);

      if (!betterImageUrl || betterImageUrl === product.image_url) continue;

      const { error: updateError } = await supabase
        .from('products')
        .update({ image_url: betterImageUrl })
        .eq('id', product.id);

      if (updateError) throw updateError;
      updated += 1;
      console.log(`updated image: ${product.platform} - ${product.name}`);
    } catch (err) {
      console.error(`failed image update for ${product.id}:`, err.message);
    }
  }

  console.log(`done. updated=${updated}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
