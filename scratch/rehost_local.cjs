
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BUCKET = 'redebrasil-images-prod';
const PUBLIC_DOMAIN = 'https://img.redebrasilofertas.com.br'; // We still use the public domain for the URL in DB

async function run() {
    console.log("Starting LOCAL rehost for targeted products...");

    const products = [
        { id: 'tv-sam-55', name: 'Samsung Smart TV 55" Crystal UHD 4K U8100F 2025' },
        { id: 'nb-acer-a5', name: 'Notebook Acer Aspire 5 A515-57-55B8' },
        { id: 'sb-sam-q800', name: 'Soundbar Samsung HW-Q800F' }
    ];

    if (!fs.existsSync('tmp')) fs.mkdirSync('tmp');

    for (const item of products) {
        console.log(`Processing ${item.name}...`);
        try {
            // Get current URL from local D1
            const queryCmd = `npx wrangler d1 execute redebrasil-db --command="SELECT image_url FROM products WHERE id = '${item.id}'" --local --json`;
            const output = execSync(queryCmd).toString();
            const data = JSON.parse(output);
            const p = data[0].results?.[0];

            if (!p || !p.image_url) {
                console.log(`  Not found in local DB.`);
                continue;
            }

            const urlToFetch = p.image_url;
            console.log(`  Downloading: ${urlToFetch}...`);
            
            const urlObj = new URL(urlToFetch);
            let ext = path.extname(urlObj.pathname).replace('.', '') || 'jpg';
            if (ext.length > 5) ext = 'jpg';

            const filename = `products/${crypto.randomUUID()}.${ext}`;
            const localPath = path.join('tmp', `temp_img.${ext}`);

            const res = await fetch(urlToFetch, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
                }
            });
            
            if (!res.ok) throw new Error(`Download failed: ${res.status}`);
            const buffer = await res.arrayBuffer();
            fs.writeFileSync(localPath, Buffer.from(buffer));

            console.log(`  Uploading to LOCAL R2: ${filename}...`);
            const uploadCmd = `npx wrangler r2 object put ${BUCKET}/${filename} --file=${localPath} --local`;
            execSync(uploadCmd);

            const newUrl = `${PUBLIC_DOMAIN}/${filename}`;
            console.log(`  Updating local D1 with: ${newUrl}...`);
            const updateCmd = `npx wrangler d1 execute redebrasil-db --command="UPDATE products SET image_url = '${newUrl}' WHERE id = '${item.id}'" --local`;
            execSync(updateCmd);

            console.log('  Success!');
            fs.unlinkSync(localPath);
        } catch (e) {
            console.error(`  Failed:`, e.message);
        }
    }

    console.log("Local rehost finished!");
}

run();
