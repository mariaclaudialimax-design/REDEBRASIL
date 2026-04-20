
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BUCKET = 'redebrasil-images-prod';
const PUBLIC_DOMAIN = 'https://img.redebrasilofertas.com.br';

async function run() {
    console.log('Fetching PREMIUM products missing R2 images (with User-Agent)...');
    const queryCmd = `.\\node_modules\\.bin\\wrangler.cmd d1 execute redebrasil-db --command="SELECT id, name, image_url FROM products WHERE image_url NOT LIKE '%img.redebrasilofertas.com.br%' AND platform IN ('amazon', 'shopee', 'magalu') AND image_url <> '' LIMIT 60" --remote --json`;
    const output = execSync(queryCmd).toString();
    const data = JSON.parse(output);
    const products = data[0].results || [];

    console.log(`Found ${products.length} premium products to migrate.`);

    if (!fs.existsSync('tmp')) fs.mkdirSync('tmp');

    for (const p of products) {
        console.log(`Processing: ${p.name}...`);
        try {
            const urlObj = new URL(p.image_url);
            let ext = path.extname(urlObj.pathname).replace('.', '') || 'jpg';
            if (ext.length > 5) ext = 'jpg';

            const filename = `products/${crypto.randomUUID()}.${ext}`;
            const localPath = path.join('tmp', `temp_img.${ext}`);

            const res = await fetch(p.image_url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
                }
            });
            if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
            const buffer = await res.arrayBuffer();
            fs.writeFileSync(localPath, Buffer.from(buffer));

            console.log(`  Uploading to R2: ${filename}...`);
            const uploadCmd = `.\\node_modules\\.bin\\wrangler.cmd r2 object put ${BUCKET}/${filename} --file=${localPath} --remote`;
            execSync(uploadCmd);

            const newUrl = `${PUBLIC_DOMAIN}/${filename}`;
            console.log(`  Updating D1 with: ${newUrl}...`);
            const updateCmd = `.\\node_modules\\.bin\\wrangler.cmd d1 execute redebrasil-db --command="UPDATE products SET image_url = '${newUrl}' WHERE id = '${p.id}'" --remote`;
            execSync(updateCmd);

            console.log('  Success!');
            fs.unlinkSync(localPath);
        } catch (e) {
            console.error(`  Failed to process ${p.name}:`, e.message);
        }
    }

    console.log('Premium migration finished!');
}

run();
