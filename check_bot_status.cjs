const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function checkBot() {
  const { data: config, error } = await supabase
    .from('automation_settings')
    .select('*')
    .eq('id', 'shopee_bot')
    .single();

  if (error) {
    console.error("Erro ao buscar config do bot:", error);
    return;
  }

  console.log("--- STATUS DO BOT SHOPEE ---");
  console.log("Ativo:", config.is_active);
  console.log("Última Execução:", config.last_run);
  console.log("Intervalo (min):", config.interval_min);
  console.log("Página Atual:", config.current_page);
  
  const now = new Date();
  const lastRun = new Date(config.last_run);
  console.log("Diferença (min):", (now - lastRun) / (1000 * 60));
}

checkBot();
