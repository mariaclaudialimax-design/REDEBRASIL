import fs from 'node:fs';
import path from 'node:path';

const filePath = 'functions/api/category-utils.js';
let content = fs.readFileSync(filePath, 'utf8');

// Fix the CATEGORY_OPTIONS array and strings
content = content.replace(/'Eletr.nicos'/g, "'Eletrônicos'");
content = content.replace(/'Casa e Decora..o'/g, "'Casa e Decoração'");
content = content.replace(/'Moda e Acess.rios'/g, "'Moda e Acessórios'");
content = content.replace(/'Beleza e Sa.de'/g, "'Beleza e Saúde'");
content = content.replace(/'Beb.s'/g, "'Bebês'");

// Fix the PRIORITY_CATEGORY_PATTERNS
content = content.replace(/category: 'Moda e Acess.rios'/g, "category: 'Moda e Acessórios'");
content = content.replace(/category: 'Casa e Decora..o'/g, "category: 'Casa e Decoração'");
content = content.replace(/category: 'Beleza e Sa.de'/g, "category: 'Beleza e Saúde'");
content = content.replace(/category: 'Beb.s'/g, "category: 'Bebês'");

fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed encoding in category-utils.js');
