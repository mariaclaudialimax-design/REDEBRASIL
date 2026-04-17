const fs = require('fs');
const { execFileSync } = require('child_process');

const SQL_FILE = process.argv[2] || 'tmp/super_import_boom.sql';
const DB_NAME = process.argv[3] || 'redebrasil-db';
const MAX_CMD_CHARS = 7000;
const MAX_RETRIES = 3;

function getNodePath() {
  const win = 'C:\\Program Files\\nodejs\\node.exe';
  if (process.platform === 'win32' && fs.existsSync(win)) return win;
  return 'node';
}

function getWranglerCliPath() {
  const local = 'node_modules/wrangler/bin/wrangler.js';
  if (fs.existsSync(local)) return local;
  throw new Error('wrangler.js nao encontrado em node_modules/wrangler/bin');
}

function execCommand(sql) {
  const args = [getWranglerCliPath(), 'd1', 'execute', DB_NAME, '--remote', '--command', String(sql || ''), '--json'];
  return execFileSync(getNodePath(), args, { stdio: 'pipe', maxBuffer: 40 * 1024 * 1024 }).toString();
}

function buildBatches(lines) {
  const batches = [];
  let current = '';
  for (const line of lines) {
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > MAX_CMD_CHARS) {
      if (current) batches.push(current);
      current = line;
    } else {
      current = candidate;
    }
  }
  if (current) batches.push(current);
  return batches;
}

function main() {
  if (!fs.existsSync(SQL_FILE)) {
    throw new Error(`Arquivo nao encontrado: ${SQL_FILE}`);
  }

  const raw = fs.readFileSync(SQL_FILE, 'utf8');
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) {
    console.log('Nenhuma query para aplicar.');
    return;
  }

  const batches = buildBatches(lines);
  console.log(`Aplicando ${lines.length} inserts em ${batches.length} lotes...`);

  let doneBatches = 0;
  for (let i = 0; i < batches.length; i += 1) {
    const batchSql = batches[i];
    let ok = false;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        execCommand(batchSql);
        ok = true;
        break;
      } catch (error) {
        if (attempt === MAX_RETRIES) {
          throw new Error(`Falha no lote ${i + 1}/${batches.length}: ${error.message}`);
        }
      }
    }
    if (ok) {
      doneBatches += 1;
      if (doneBatches % 25 === 0 || doneBatches === batches.length) {
        console.log(`Progresso: ${doneBatches}/${batches.length} lotes`);
      }
    }
  }

  console.log('Aplicacao concluida.');
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
