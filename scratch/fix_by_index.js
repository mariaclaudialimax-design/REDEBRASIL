import fs from 'node:fs';

const filePath = 'functions/api/category-utils.js';
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

// Fix CATEGORY_OPTIONS
lines[1] = "  'Eletrônicos',";
lines[2] = "  'Casa e Decoração',";
lines[3] = "  'Moda e Acessórios',";
lines[4] = "  'Beleza e Saúde',";
lines[8] = "  'Bebês',";

// Fix CATEGORY_DEFAULT
lines[14] = "export const CATEGORY_DEFAULT = 'Eletrônicos';";

// Fix SOURCE_REQUIRES_INFERENCE
lines[17] = "const SOURCE_REQUIRES_INFERENCE = new Set(['Pet', 'Bebês', 'Pesca']);";

fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
console.log('Fixed lines by index.');
