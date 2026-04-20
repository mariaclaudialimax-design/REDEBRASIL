
const { execSync } = require('child_process');
const fs = require('fs');

const sql = fs.readFileSync('scratch/import_premium.sql', 'utf8');
const lines = sql.split('\n').filter(line => line.trim().startsWith('INSERT'));

console.log(`Starting import of ${lines.length} products...`);

for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    console.log(`[${i+1}/${lines.length}] Importing...`);
    try {
        // Double quotes for Windows CMD, escaping internal single quotes is handled by the SQL format
        const cmd = `.\\node_modules\\.bin\\wrangler.cmd d1 execute redebrasil-db --command="${line.replace(/"/g, '\\"')}" --remote`;
        execSync(cmd, { stdio: 'inherit' });
    } catch (e) {
        console.error(`Failed to import line ${i+1}:`, e.message);
    }
}

console.log('Finished!');
