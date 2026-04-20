
const crypto = require('crypto');
const fs = require('fs');

const shopeeProducts = [
  {
    "id": "592f2016-9482-419f-b73a-e945c8f9d7a9",
    "name": "Pulseira de Silicone para Xiaomi Redmi Watch 3 Active /Mi Watch 3 Lite mesmo modelo oficial",
    "slug": "pulseira-de-silicone-para-xiaomi-redmi-watch-3-active-mi-watch-3-lite-mesmo-mode-8j9ap",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-7rd69-m7lyimvh0v7n25",
    "price": 16.3,
    "old_price": 19.56,
    "affiliate_url": "https://shopee.com.br/product/1394180068/23698341766",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Xiaomi Oficial oficial importada via API Shopee."
  },
  {
    "id": "af7e46cf-806d-4431-9f99-091aff5ef129",
    "name": "Pulseira para Xiaomi Redmi 3 Active e Redmi Watch 3 Lite Silicone Modelo Esportivo Oficial",
    "slug": "pulseira-para-xiaomi-redmi-3-active-e-redmi-watch-3-lite-silicone-modelo-esporti-xshv9",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-7rd3n-m6z2ua8nk457a0",
    "price": 18.99,
    "old_price": 22.79,
    "affiliate_url": "https://shopee.com.br/product/1394180068/22898245905",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Xiaomi Oficial oficial importada via API Shopee."
  },
  {
    "id": "a0bab000-020d-4fa8-a3d6-0df43f751999",
    "name": "Bateria Oficial Premium Compatível com Xiaomi Certificação Anatel Qualidade Garantida 1 Ano",
    "slug": "bateria-oficial-premium-compativel-com-xiaomi-certificacao-anatel-qualidade-gara-bfxhg",
    "image_url": "https://cf.shopee.com.br/file/br-11134207-7r98o-lyz99b03y00lf6",
    "price": 75.9,
    "old_price": 91.08,
    "affiliate_url": "https://shopee.com.br/product/1206451847/23097617694",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Xiaomi Oficial oficial importada via API Shopee."
  },
  {
    "id": "b16393de-d242-4487-b1dc-3e22a7b89385",
    "name": "Pulseira de silicone oficial para xiaomi banda inteligente Mi Band 9 active / Redmi band 3",
    "slug": "pulseira-de-silicone-oficial-para-xiaomi-banda-inteligente-mi-band-9-active-redm-baw6r",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-7rdwj-mctwwc75ufp536",
    "price": 9.5,
    "old_price": 11.4,
    "affiliate_url": "https://shopee.com.br/product/1090356613/22898778635",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Xiaomi Oficial oficial importada via API Shopee."
  },
  {
    "id": "58d1c3e2-f559-452f-865c-8043d3b33b8b",
    "name": "Samsung Galaxy A32 Dual Sim 128 Gb Preto 4 Gb Ram Celular Smartphone Recondicionado em Bom Estado",
    "slug": "samsung-galaxy-a32-dual-sim-128-gb-preto-4-gb-ram-celular-smartphone-recondicion-irzke",
    "image_url": "https://cf.shopee.com.br/file/br-11134201-820me-mm0yh61ilo92ef",
    "price": 639,
    "old_price": 766.8,
    "affiliate_url": "https://shopee.com.br/product/471920491/58207260051",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Samsung Smartphone oficial importada via API Shopee."
  },
  {
    "id": "f29c6945-699c-46eb-803e-9582576b3ce2",
    "name": "Smartphone Samsung Galaxy A26 Octa-Core 5G 256GB Tela 6.7\"",
    "slug": "smartphone-samsung-galaxy-a26-octa-core-5g-256gb-tela-6-7-a3l1r",
    "image_url": "https://cf.shopee.com.br/file/br-11134207-820la-ml6t55lre2o6b9",
    "price": 1640.99,
    "old_price": 1969.19,
    "affiliate_url": "https://shopee.com.br/product/359168917/47806322995",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Samsung Smartphone oficial importada via API Shopee."
  },
  {
    "id": "2bf358f6-ea2e-4f00-9b3e-4786cf12613c",
    "name": "Samsung 1TB 2TB 2 Em 1 Flash Drive De Metal De Alta Velocidade USB Tipo-C U Stick SmartPhone MacBook Tablet",
    "slug": "samsung-1tb-2tb-2-em-1-flash-drive-de-metal-de-alta-velocidade-usb-tipo-c-u-stic-x7p6f",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-82605-mkl6t6rg2vi9ce",
    "price": 79.9,
    "old_price": 95.88,
    "affiliate_url": "https://shopee.com.br/product/1546452361/55757006979",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Samsung Smartphone oficial importada via API Shopee."
  },
  {
    "id": "a32dc5b2-e109-4f82-95f1-79415ed4d090",
    "name": "Smartphone Samsung Galaxy A56 5G 256GB 8GB RAM NFC Câmera Tripla 50MP Frontal 12MP Preto",
    "slug": "smartphone-samsung-galaxy-a56-5g-256gb-8gb-ram-nfc-camera-tripla-50mp-frontal-12-l9mts",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-82613-mjk6j5mizuo4c5",
    "price": 2498,
    "old_price": 2997.6,
    "affiliate_url": "https://shopee.com.br/product/864885808/53004784470",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Samsung Smartphone oficial importada via API Shopee."
  },
  {
    "id": "fc49577b-b39d-45d5-9ba7-5e94312cd808",
    "name": "Monitor Gamer AOC 23,8 24G4/P 180Hz com Tela Widescreen IPS - Bivolt Automático",
    "slug": "monitor-gamer-aoc-23-8-24g4-p-180hz-com-tela-widescreen-ips-bivolt-automatico-ijm6g",
    "image_url": "https://cf.shopee.com.br/file/sg-11134201-8262i-mlevds2g7zlx19",
    "price": 745,
    "old_price": 894,
    "affiliate_url": "https://shopee.com.br/product/1083800536/58206212351",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Monitor AOC oficial importada via API Shopee."
  },
  {
    "id": "94e070b9-cbbd-49cb-819b-dc71991143fd",
    "name": "Monitor AOC 21\" 22B30HM23 FHD, 120Hz, 1MS, Preto",
    "slug": "monitor-aoc-21-22b30hm23-fhd-120hz-1ms-preto-kpxb1",
    "image_url": "https://cf.shopee.com.br/file/br-11134207-820m8-mlhutogfyj2f72",
    "price": 475.9,
    "old_price": 571.08,
    "affiliate_url": "https://shopee.com.br/product/1343318906/48256891203",
    "platform": "shopee",
    "category": "Ofertas",
    "description": "Oferta Monitor AOC oficial importada via API Shopee."
  }
];

const amazonProducts = [
  {
    "name": "Samsung Smart TV 55\" Crystal UHD 4K U8100F 2025",
    "price": 2820.99,
    "image_url": "https://m.media-amazon.com/images/I/71YV6mK-MKL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/Samsung-Smart-Crystal-U8100F-2025/dp/B0F5X5GYK3/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Samsung Smart TV 70\" Crystal UHD 4K U8500F 2025, Xbox Cloud Gaming",
    "price": 3959.00,
    "image_url": "https://m.media-amazon.com/images/I/71o0S2t49VL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/Samsung-U8500F-Gratuitos-Atualiza%C3%A7%C3%A3o-integrada/dp/B0F9XBG7MN/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Samsung Vision AI TV 55\" QLED ULTRA 4K QEF1 2025",
    "price": 3139.90,
    "image_url": "https://m.media-amazon.com/images/I/71X8k8zW1sL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/Samsung-Vision-QLED-ULTRA-QEF1/dp/B0F5X6Y8R6/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Samsung Vision AI TV 55\" OLED 4K S85F 2025",
    "price": 4796.55,
    "image_url": "https://m.media-amazon.com/images/I/71D0YI0oF2L._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/Samsung-Vision-OLED-S85F-2025/dp/B0FKDXHGM6/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Smart TV 4K 50\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
    "price": 2508.33,
    "image_url": "https://m.media-amazon.com/images/I/71YvE9-n6HL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0GL9F3WP5/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Smart TV 4K 55\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
    "price": 2896.42,
    "image_url": "https://m.media-amazon.com/images/I/71YvE9-n6HL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0GL9BNY9W/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Smart TV 4K 65\" LG QNED73 Portal de Games Processador AI \u03b17 Gen8 4K",
    "price": 3599.11,
    "image_url": "https://m.media-amazon.com/images/I/71YvE9-n6HL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0GL9JXK9N/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Soundbar Samsung HW-Q800F, com 5.1.2 canais, Dolby Atmos\u00ae sem fio",
    "price": 3119.00,
    "image_url": "https://m.media-amazon.com/images/I/61NlUo8GZpL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0FCYSW5T6/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Soundbar Samsung HW-Q930F, com 9.1.4 canais, Dolby Atmos\u00ae, Q-Symphony",
    "price": 4368.00,
    "image_url": "https://m.media-amazon.com/images/I/51M3v0M5I1L._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0FCYPP3V5/?tag=redebrasilofe-20",
    "platform": "amazon"
  },
  {
    "name": "Soundbar Samsung HW-Q600F, com 3.1.2 canais, Bluetooth, Subwoofer sem fio",
    "price": 2029.53,
    "image_url": "https://m.media-amazon.com/images/I/51A3L8F8LdL._AC_UL320_.jpg",
    "affiliate_url": "https://www.amazon.com.br/dp/B0FRHSQYB1/?tag=redebrasilofe-20",
    "platform": "amazon"
  }
];

const magaluProducts = [
  {
    "name": "Notebook Acer Aspire 5 A515-57-55B8 Intel Core i5 12\u00aa Geração 8GB 256GB SSD 15,6\" Full HD Windows 11",
    "price": 2879.10,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-acer-aspire-5-a515-57-55b8-intel-core-i5-12a-geracao-8gb-256gb-ssd-156-full-hd-windows-11/magazineluiza/237199500/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-acer-aspire-5-a515-57-55b8-intel-core-i5-12a-geracao-8gb-256gb-ssd-156-full-hd-windows-11/p/237199500/in/notb/",
    "platform": "magalu"
  },
  {
    "name": "Notebook Samsung Galaxy Book4 Intel Core i5-1335U 8GB 256GB SSD 15.6\" Full HD Windows 11",
    "price": 2999.00,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-samsung-galaxy-book4-intel-core-i5-1335u-8gb-256gb-ssd-15-6-full-hd-windows-11/magazineluiza/237200200/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-samsung-galaxy-book4-intel-core-i5-1335u-8gb-256gb-ssd-15-6-full-hd-windows-11/p/237200200/in/notb/",
    "platform": "magalu"
  },
  {
    "name": "Smart TV 55\" 4K UHD TCL 55P635 Wi-Fi Bluetooth HDR Google TV",
    "price": 2184.05,
    "image_url": "https://a-static.mlcdn.com.br/280x210/smart-tv-55-4k-uhd-tcl-55p635-wi-fi-bluetooth-hdr-google-tv/magazineluiza/236056700/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/smart-tv-55-4k-uhd-tcl-55p635-wi-fi-bluetooth-hdr-google-tv/p/236056700/et/tv4k/",
    "platform": "magalu"
  },
  {
    "name": "Notebook Acer Aspire 3 A315-510P-34XC Intel Core i3 8GB 256GB SSD 15,6\" Full HD Windows 11",
    "price": 1979.10,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-acer-aspire-3-a315-510p-34xc-intel-core-i3-8gb-256gb-ssd-156-full-hd-windows-11/magazineluiza/237199400/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-acer-aspire-3-a315-510p-34xc-intel-core-i3-8gb-256gb-ssd-156-full-hd-windows-11/p/237199400/in/notb/",
    "platform": "magalu"
  },
  {
    "name": "Smart TV 50\" 4K UHD TCL 50P635 Wi-Fi Bluetooth HDR Google TV",
    "price": 1899.05,
    "image_url": "https://a-static.mlcdn.com.br/280x210/smart-tv-50-4k-uhd-tcl-50p635-wi-fi-bluetooth-hdr-google-tv/magazineluiza/236056600/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/smart-tv-50-4k-uhd-tcl-50p635-wi-fi-bluetooth-hdr-google-tv/p/236056600/et/tv4k/",
    "platform": "magalu"
  },
  {
    "name": "Notebook Samsung Galaxy Book2 Intel Core i5-1235U 8GB 256GB SSD 15.6\" Full HD Windows 11",
    "price": 2799.00,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-samsung-galaxy-book2-intel-core-i5-1235u-8gb-256gb-ssd-15-6-full-hd-windows-11/magazineluiza/236746800/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-samsung-galaxy-book2-intel-core-i5-1235u-8gb-256gb-ssd-15-6-full-hd-windows-11/p/236746800/in/notb/",
    "platform": "magalu"
  },
  {
    "name": "Smart TV 43\" 4K UHD TCL 43P635 Wi-Fi Bluetooth HDR Google TV",
    "price": 1699.00,
    "image_url": "https://a-static.mlcdn.com.br/280x210/smart-tv-43-4k-uhd-tcl-43p635-wi-fi-bluetooth-hdr-google-tv/magazineluiza/236056500/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/smart-tv-43-4k-uhd-tcl-43p635-wi-fi-bluetooth-hdr-google-tv/p/236056500/et/tv4k/",
    "platform": "magalu"
  },
  {
    "name": "Notebook Acer Nitro 5 AN515-58-54W9 Intel Core i5 8GB 512GB SSD RTX 3050 15,6\" Full HD 144Hz Windows 11",
    "price": 4139.10,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-acer-nitro-5-an515-58-54w9-intel-core-i5-8gb-512gb-ssd-rtx-3050-156-full-hd-144hz-windows-11/magazineluiza/237200400/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-acer-nitro-5-an515-58-54w9-intel-core-i5-8gb-512gb-ssd-rtx-3050-156-full-hd-144hz-windows-11/p/237200400/in/notb/",
    "platform": "magalu"
  },
  {
    "name": "Smart TV 65\" 4K UHD TCL 65P635 Wi-Fi Bluetooth HDR Google TV",
    "price": 3099.00,
    "image_url": "https://a-static.mlcdn.com.br/280x210/smart-tv-65-4k-uhd-tcl-65p635-wi-fi-bluetooth-hdr-google-tv/magazineluiza/236056800/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/smart-tv-65-4k-uhd-tcl-65p635-wi-fi-bluetooth-hdr-google-tv/p/236056800/et/tv4k/",
    "platform": "magalu"
  },
  {
    "name": "Notebook Samsung Galaxy Book4 Pro Intel Core Ultra 7 16GB 512GB SSD 14\" Dynamic AMOLED 2X Touch Windows 11",
    "price": 8499.00,
    "image_url": "https://a-static.mlcdn.com.br/280x210/notebook-samsung-galaxy-book4-pro-intel-core-ultra-7-16gb-512gb-ssd-14-dynamic-amoled-2x-touch-windows-11/magazineluiza/237200500/039c6a1e3b6e8e5a6b0c6a5e8e8e8e8e.jpg",
    "affiliate_url": "https://www.magazineluiza.com.br/notebook-samsung-galaxy-book4-pro-intel-core-ultra-7-16gb-512gb-ssd-14-dynamic-amoled-2x-touch-windows-11/p/237200500/in/notb/",
    "platform": "magalu"
  }
];

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

const allProducts = [
    ...shopeeProducts,
    ...amazonProducts.map(p => ({
        ...p,
        id: crypto.randomUUID(),
        slug: generateSlug(p.name),
        old_price: Math.round(p.price * 1.15 * 100) / 100,
        category: 'Eletrônicos',
        description: 'Smart TV / Soundbar Premium capturada na Amazon.'
    })),
    ...magaluProducts.map(p => ({
        ...p,
        id: crypto.randomUUID(),
        slug: generateSlug(p.name),
        old_price: Math.round(p.price * 1.12 * 100) / 100,
        category: 'Informática',
        description: 'Notebook / TV TCL capturada no Magalu.'
    }))
];

let sql = '-- PREMIUM PRODUCTS IMPORT\n';
for (const p of allProducts) {
    const nameStr = p.name.replace(/'/g, "''");
    const slugStr = p.slug.replace(/'/g, "''");
    const imgStr = p.image_url.replace(/'/g, "''");
    const affStr = p.affiliate_url.replace(/'/g, "''");
    const descStr = p.description.replace(/'/g, "''");
    const catStr = p.category.replace(/'/g, "''");
    
    sql += `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category, is_public, is_archived) VALUES ('${p.id}', '${nameStr}', '${slugStr}', '${imgStr}', ${p.price}, ${p.old_price}, '${descStr}', '[]', '${affStr}', '${affStr}', '${p.platform}', '${catStr}', 1, 0);\n`;
}

fs.writeFileSync('scratch/import_premium.sql', sql);
console.log(`Generated scratch/import_premium.sql with ${allProducts.length} items.`);
