require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

function normalizeImageUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/\//.test(raw)) return `https:${raw}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)) return `https://${raw}`;
  return raw;
}

async function loadBrokenProducts() {
  const pageSize = 1000;
  let from = 0;
  const rows = [];

  for (;;) {
    const { data, error } = await supabase
      .from('products')
      .select('id,name,platform,image_url,created_at')
      .eq('platform', 'shopee')
      .like('image_url', 'img.redebrasilofertas.com.br/%')
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function main() {
  const brokenProducts = await loadBrokenProducts();

  if (!brokenProducts.length) {
    console.log('Nenhum produto com image_url quebrada foi encontrado.');
    return;
  }

  console.log(`Encontrados ${brokenProducts.length} produtos da Shopee com image_url sem protocolo.`);

  let updated = 0;
  for (const product of brokenProducts) {
    const normalized = normalizeImageUrl(product.image_url);
    if (!normalized || normalized === product.image_url) continue;

    const { error } = await supabase
      .from('products')
      .update({ image_url: normalized })
      .eq('id', product.id);

    if (error) {
      console.error(`Erro ao atualizar ${product.id}: ${error.message}`);
      continue;
    }

    updated += 1;
    console.log(`Atualizado: ${product.name}`);
  }

  console.log(`Concluído. ${updated} produto(s) corrigido(s).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
