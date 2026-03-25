const fs = require('fs');
const { execSync } = require('child_process');

const vars = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_KEY',
  'META_ACCESS_TOKEN',
  'VITE_META_APP_ID',
  'META_APP_SECRET',
  'VITE_SHOPEE_APP_ID',
  'SHOPEE_SECRET',
  'EVOLUTION_API_URL',
  'EVOLUTION_API_KEY',
  'EVOLUTION_INSTANCE_NAME',
  'EVOLUTION_WA_GROUP_ID'
];
const PROJECT_NAME = 'redebrasil';
const envFile = fs.readFileSync('.env', 'utf8');

const lines = envFile.split('\n');

for (const line of lines) {
  const trimmedLine = line.trim();
  if (!trimmedLine || trimmedLine.startsWith('#')) continue;

  const [key, ...valueArr] = trimmedLine.split('=');
  let value = valueArr.join('=').trim();
  
  // Remove quotes
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }

  if (key.startsWith('VITE_')) {
    console.log(`Configuring environment variable: ${key}`);
    try {
      execSync(`npx wrangler pages project config vars set ${key}=${value} --project-name ${PROJECT_NAME}`);
    } catch (err) {
      console.error(`Failed to set variable ${key}: ${err.message}`);
    }
  } else {
    console.log(`Uploading secret: ${key}`);
    try {
      // In Windows powershell/cmd, we can echo the value into the command
      execSync(`echo ${value} | npx wrangler pages secret put ${key} --project-name ${PROJECT_NAME}`, { stdio: 'inherit', shell: true });
    } catch (err) {
      console.error(`Failed to upload secret ${key}: ${err.message}`);
    }
  }
}

console.log('Finalizado!');
