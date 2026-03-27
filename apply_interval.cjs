const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

async function setBotInterval() {
  const { data, error } = await supabase
    .from('automation_settings')
    .update({ interval_min: 5 })
    .eq('id', 'shopee_bot')
    .select();

  if (error) {
    console.error("Erro ao aplicar 5 min:", error);
  } else {
    console.log("✅ Intervalo de 5 Minutos Ativado com Sucesso!", JSON.stringify(data));
  }
}

setBotInterval();
