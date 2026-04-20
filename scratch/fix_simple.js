import fs from 'node:fs';

const filePath = 'functions/api/category-utils.js';
let content = fs.readFileSync(filePath, 'utf8');

// These are the broken sequences I saw in the output
content = content.replace(/Eletr.nicos/g, 'Eletrônicos');
content = content.replace(/Decora.o/g, 'Decoração');
content = content.replace(/Acess.rios/g, 'Acessórios');
content = content.replace(/Sa.de/g, 'Saúde');
content = content.replace(/Beb.s/g, 'Bebês');

fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed encoding using regex matches.');
