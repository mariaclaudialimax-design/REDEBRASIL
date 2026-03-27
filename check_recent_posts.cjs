const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function checkRecentPosts() {
  const { data: products, error } = await supabase
    .from('products')
    .select('name, created_at, platform')
    .eq('platform', 'shopee')
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    console.error("Erro ao buscar produtos:", error);
    return;
  }

  console.log("--- ÚLTIMAS 5 POSTAGENS DA SHOPEE ---");
  products.forEach(p => {
    console.log(`- [${p.created_at}] ${p.name}`);
  });
}

checkRecentPosts();
