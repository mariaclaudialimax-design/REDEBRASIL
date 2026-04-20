
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BUCKET = 'redebrasil-images-prod';
const PUBLIC_DOMAIN = 'https://img.redebrasilofertas.com.br';

const PREMIUM_NAMES = [
  "Pulseira de Silicone para Xiaomi Redmi Watch 3 Active /Mi Watch 3 Lite mesmo modelo oficial",
  "Pulseira para Xiaomi Redmi 3 Active e Redmi Watch 3 Lite Silicone Modelo Esportivo Oficial",
  "Bateria Oficial Premium Compatível com Xiaomi Certificação Anatel Qualidade Garantida 1 Ano",
  "Pulseira de silicone oficial para xiaomi banda inteligente Mi Band 9 active / Redmi band 3",
  "Samsung Galaxy A32 Dual Sim 128 Gb Preto 4 Gb Ram Celular Smartphone Recondicionado em Bom Estado",
  "Smartphone Samsung Galaxy A26 Octa-Core 5G 256GB Tela 6.7\"",
  "Samsung 1TB 2TB 2 Em 1 Flash Drive De Metal De Alta Velocidade USB Tipo-C U Stick SmartPhone MacBook Tablet",
  "Smartphone Samsung Galaxy A56 5G 256GB 8GB RAM NFC Câmera Tripla 50MP Frontal 12MP Preto",
  "Monitor Gamer AOC 23,8 24G4/P 180Hz com Tela Widescreen IPS - Bivolt Automático",
  "Monitor AOC 21\" 22B30HM23 FHD, 120Hz, 1MS, Preto",
  "Samsung Smart TV 55\" Crystal UHD 4K U8100F 2025",
  "Samsung Smart TV 70\" Crystal UHD 4K U8500F 2025, Xbox Cloud Gaming",
  "Samsung Vision AI TV 55\" QLED ULTRA 4K QEF1 2025",
  "Samsung Vision AI TV 55\" OLED 4K S85F 2025",
  "Smart TV 4K 50\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
  "Smart TV 4K 55\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
  "Smart TV 4K 65\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
  "Soundbar Samsung HW-Q800F, com 5.1.2 canais, Dolby Atmos\u00ae sem fio",
  "Soundbar Samsung HW-Q930F, com 9.1.4 canais, Dolby Atmos\u00ae, Q-Symphony",
  "Soundbar Samsung HW-Q600F, com 3.1.2 canais, Bluetooth, Subwoofer sem fio",
  "Notebook Acer Aspire 5 A515-57-55B8 Intel Core i5 12\u00aa Geração 8GB 256GB SSD 15,6\" Full HD Windows 11",
  "Notebook Samsung Galaxy Book4 Intel Core i5-1335U 8GB 256GB SSD 15.6\" Full HD Windows 11",
  "Smart TV 55\" 4K UHD TCL 55P635 Wi-Fi Bluetooth HDR Google TV",
  "Notebook Acer Aspire 3 A315-510P-34XC Intel Core i3 8GB 256GB SSD 15,6\" Full HD Windows 11",
  "Smart TV 50\" 4K UHD TCL 50P635 Wi-Fi Bluetooth HDR Google TV",
  "Notebook Samsung Galaxy Book2 Intel Core i5-1235U 8GB 256GB SSD 15.6\" Full HD Windows 11",
  "Smart TV 43\" 4K UHD TCL 43P635 Wi-Fi Bluetooth HDR Google TV",
  "Notebook Acer Nitro 5 AN515-58-54W9 Intel Core i5 8GB 512GB SSD RTX 3050 15,6\" Full HD 144Hz Windows 11",
  "Smart TV 65\" 4K UHD TCL 65P635 Wi-Fi Bluetooth HDR Google TV",
  "Notebook Samsung Galaxy Book4 Pro Intel Core Ultra 7 16GB 512GB SSD 14\" Dynamic AMOLED 2X Touch Windows 11"
];

async function run() {
    console.log(`Starting migration for ${PREMIUM_NAMES.length} TARGETED premium products...`);

    if (!fs.existsSync('tmp')) fs.mkdirSync('tmp');

    for (const name of PREMIUM_NAMES) {
        console.log(`Searching: ${name}...`);
        try {
            const queryCmd = `.\\node_modules\\.bin\\wrangler.cmd d1 execute redebrasil-db --command="SELECT id, image_url, platform FROM products WHERE name = '${name.replace(/'/g, "''")}' LIMIT 1" --remote --json`;
            const output = execSync(queryCmd).toString();
            const data = JSON.parse(output);
            const p = data[0].results?.[0];

            if (!p || !p.image_url) {
                console.log(`  Not found in DB or missing image_url.`);
                continue;
            }

            if (p.image_url.includes(PUBLIC_DOMAIN)) {
                console.log(`  Already migrated.`);
                continue;
            }

            let urlToFetch = p.image_url;
            // Fix Amazon URLs if needed (simplified heuristic)
            if (p.platform === 'amazon' && urlToFetch.includes('_AC_UL320_')) {
                urlToFetch = urlToFetch.replace('_AC_UL320_', '_AC_SX522_');
            }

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
            console.error(`  Failed to process ${name}:`, e.message);
        }
    }

    console.log('Targeted migration finished!');
}

run();
