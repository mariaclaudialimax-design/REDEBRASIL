const { execSync } = require('child_process');
const fs = require('fs');

// Importing logic from automation-profiles.js but locally in this script to be standalone
const BRAND_PATTERNS = [
  /\b(apple|samsung|xiaomi|motorola|lg|dell|lenovo|asus|acer|hp|philips|sony|jbl|logitech|anker|kingston|sandisk)\b/i,
  /\b(nike|adidas|puma|olympikus|mizuno|fila|under armour|trifil|kolosh|havaianas)\b/i,
  /\b(natura|loreal|l'oréal|elseve|vichy|cerave|isdin|eudora|boticario|o boticario|victoria's secret)\b/i,
  /\b(mondial|arno|tramontina|brastemp|consul|electrolux|aramoveis|multimoveis|cosco|safety 1st)\b/i,
  /\b(motul|bosch|philco|britania|fischer)\b/i,
];

function getDiscountPercent(p) {
  const price = Number(p.price || 0);
  const oldPrice = Number(p.old_price || 0);
  if (!(price > 0) || !(oldPrice > price)) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

function scoreProduct(p) {
  const discount = getDiscountPercent(p);
  const isBrand = BRAND_PATTERNS.some(pat => pat.test(p.name));
  const brandBonus = isBrand ? 18 : 0;
  const imageBonus = p.image_url ? 8 : 0;
  const couponBonus = p.coupon_code ? 6 : 0;
  const freshnessBonus = 8;
  
  let score = Math.max(0, Math.min(100, discount + brandBonus + imageBonus + couponBonus + freshnessBonus));
  
  let tier = 'fallback';
  if (score >= 70) tier = 'premium';
  else if (score >= 40) tier = 'ok';
  
  return { score, tier };
}

function executeSQL(cmd) {
    return execSync(`pnpm wrangler d1 execute redebrasil-db --remote --command "${cmd.replace(/"/g, '\\"')}" --json`, { maxBuffer: 50 * 1024 * 1024 }).toString();
}

async function run() {
    console.log('Fetching products to score...');
    const out = JSON.parse(executeSQL("SELECT id, name, price, old_price, image_url, coupon_code FROM products"));
    const products = out[0]?.results || [];
    console.log(`Scoring ${products.length} products...`);
    
    let sql = '';
    let count = 0;
    for (const p of products) {
        const { score, tier } = scoreProduct(p);
        sql += `UPDATE products SET quality_score = ${score}, quality_tier = '${tier}' WHERE id = '${p.id}';\n`;
        count++;
        
        if (count % 500 === 0) {
            fs.writeFileSync('scores.sql', sql);
            console.log(`Updating batch ${count}...`);
            execSync(`pnpm wrangler d1 execute redebrasil-db --remote --file=scores.sql --yes`);
            sql = '';
        }
    }
    if (sql) {
        fs.writeFileSync('scores.sql', sql);
        execSync(`pnpm wrangler d1 execute redebrasil-db --remote --file=scores.sql --yes`);
    }
    console.log('Done!');
}

run();
