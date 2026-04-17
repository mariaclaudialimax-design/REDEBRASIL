
import { execSync } from 'child_process';
import fs from 'fs';

const chunks = [
    fs.readFileSync('chunk_0.sql', 'utf8'),
    fs.readFileSync('chunk_1.sql', 'utf8'),
    fs.readFileSync('chunk_2.sql', 'utf8')
];

for (let chunk of chunks) {
    const lines = chunk.split('\n');
    for (let line of lines) {
        if (line.startsWith('INSERT INTO products')) {
            try {
                // Try executing a single multi-row insert
                const cmd = `npx wrangler d1 execute redebrasil-db --remote --command=${JSON.stringify(line)} --yes`;
                console.log("Executando lote...");
                execSync(cmd, { stdio: 'inherit' });
            } catch (e) {
                console.error("Erro no lote: ", e.message);
            }
        }
    }
}
