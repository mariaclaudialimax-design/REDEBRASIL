
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  console.log('--- Database Migration & Settings Update ---');

  // 1. Add columns to products and settings if they don't exist
  // We use rpc 'exec_sql' if it exists, but typically for a quick fix we try to select/update.
  // Since we can't run arbitrary SQL easily without a pre-defined RPC, 
  // we'll try to just upsert the settings. If it fails, we know for sure the columns are missing.
  
  const telegramBotToken = '8514209520:AAFPLq7HbYPPUT0Ka3HSJ-7mMxiX1YEJ4A';
  const telegramChatId = '@RedeBrasilOfertas';

  console.log('Updating settings...');
  const { error: settingsError } = await supabase
    .from('settings')
    .upsert({ 
      id: 'global',
      telegram_bot_token: telegramBotToken,
      telegram_chat_id: telegramChatId
    });

  if (settingsError) {
    if (settingsError.message.includes('column') || settingsError.code === '42703') {
      console.error('❌ Missing columns in database. You MUST run the SQL migration in Supabase Dashboard:');
      console.log(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS coupon_code TEXT;
      ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT;
      ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;
      `);
    } else {
      console.error('Error updating settings:', settingsError);
    }
  } else {
    console.log('✅ Settings updated successfully with Telegram keys.');
  }

  // Also try to check if we can update a product to test coupon_code column
  const { error: productError } = await supabase
    .from('products')
    .select('coupon_code')
    .limit(1);

  if (productError && (productError.message.includes('column') || productError.code === '42703')) {
     console.error('❌ products table is missing coupon_code column.');
  } else {
     console.log('✅ products table is ready for coupons.');
  }
}

run();
