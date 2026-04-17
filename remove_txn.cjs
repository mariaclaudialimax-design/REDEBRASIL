const fs = require('fs');
let content = fs.readFileSync('magalu_super_import.sql', 'utf8');
content = content.replace('BEGIN TRANSACTION;\n', '').replace('COMMIT;\n', '');
fs.writeFileSync('magalu_super_import.sql', content);
console.log('Removed transactions from SQL');
