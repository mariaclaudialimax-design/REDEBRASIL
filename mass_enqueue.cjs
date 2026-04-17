const crypto = require('crypto');
const fs = require('fs');
const { execSync } = require('child_process');

// Config
const BATCH_SIZE = 500;
const LIMIT = 8000;
const BASE_URL = "https://redebrasilofertas.com.br";

function toIsoNow() { return new Date().toISOString(); }
function formatMoney(v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function executeSQL(command) {
    const cmd = `pnpm wrangler d1 execute redebrasil-db --remote --command "${command.replace(/"/g, '\\"')}" --json`;
    const out = execSync(cmd, { maxBuffer: 25 * 1024 * 1024 }).toString();
    try {
        const parsed = JSON.parse(out);
        return parsed[0]?.results || [];
    } catch(e) { return []; }
}

async function run() {
    console.log('--- MASS DISPATCH INJECTION ---');
    
    // 1. Get Active Targets
    console.log('Fetching active targets...');
    const targets = executeSQL("SELECT group_jid, subject, category_slug, group_type, whatsapp_delay_minutes, telegram_chat_id, allow_telegram_post, telegram_delay_minutes FROM whatsapp_groups WHERE is_active = 1 AND is_archived = 0 AND send_offers = 1 AND allow_auto_post = 1");
    if (!targets.length) { console.log('No active targets found.'); return; }
    console.log(`Found ${targets.length} active targets.`);

    // 2. Get Products (Latest 10,000)
    // 2. Get Products (Latest 10,000)
    console.log(`Fetching latest ${LIMIT} products...`);
    const products = executeSQL(`SELECT id, name, slug, image_url, price, old_price, coupon_code, category, platform FROM products WHERE is_public = 1 AND is_archived = 0 ORDER BY created_at DESC LIMIT ${LIMIT}`);
    if (!products.length) { console.log('No products found.'); return; }
    console.log(`Successfully fetched ${products.length} products to enqueue.`);
    
    // 3. Get Sent Logs (Safety check against duplicates)
    console.log('Fetching sent logs for deduplication...');
    // We only check for products from the last 30 days to keep the set manageable
    const sentLogs = executeSQL("SELECT group_jid, product_id FROM whatsapp_dispatch_logs WHERE status = 'sent' AND created_at > datetime('now', '-30 days')");
    const sentSet = new Set(sentLogs.map(l => `${l.group_jid}:${l.product_id}`));
    console.log(`Found ${sentLogs.length} recent sent logs.`);

    let totalEnqueued = 0;
    let totalSkipped = 0;
    
    // Pre-calculate items to avoid heavy SQL logic inside loop
    const queueItems = [];
    for (const p of products) {
        const snap = JSON.stringify({ 
            id: p.id, slug: p.slug, name: p.name, price: p.price, 
            old_price: p.old_price, coupon_code: p.coupon_code || null, 
            image_url: p.image_url || null, category: p.category || null, platform: p.platform || null 
        });

        for (const t of targets) {
            // WhatsApp target
            if (t.group_jid) {
                const logKey = `${t.group_jid}:${p.id}`;
                if (sentSet.has(logKey)) {
                    totalSkipped++;
                    continue;
                }

                const payload = JSON.stringify({
                    base_url: BASE_URL,
                    ai_caption: null,
                    subject: t.subject,
                    group_jid: t.group_jid,
                    delay_minutes: t.whatsapp_delay_minutes || 10,
                    quality: 100,
                    product: JSON.parse(snap)
                });
                queueItems.push({
                    channel: 'whatsapp',
                    target_ref: `whatsapp:${t.group_jid}`,
                    group_jid: t.group_jid,
                    product_id: String(p.id),
                    product_slug: p.slug,
                    category_slug: p.category,
                    payload,
                    status: 'pending',
                    available_after: toIsoNow()
                });
            }
            // Telegram target
            if (t.allow_telegram_post && t.telegram_chat_id) {
                const payload = JSON.stringify({
                    base_url: BASE_URL,
                    chat_id: t.telegram_chat_id,
                    delay_minutes: t.telegram_delay_minutes || 10,
                    quality: 100,
                    product: JSON.parse(snap)
                });
                queueItems.push({
                    channel: 'telegram',
                    target_ref: `telegram:${t.telegram_chat_id}`,
                    group_jid: null,
                    product_id: String(p.id),
                    product_slug: p.slug,
                    category_slug: p.category,
                    payload,
                    status: 'pending',
                    available_after: toIsoNow()
                });
            }
        }
    }

    console.log(`Total queue instances to create: ${queueItems.length}`);

    // Create SQL file for bulk insertion
    let sql = '';
    let currentBatchCount = 0;
    
    for (let i = 0; i < queueItems.length; i++) {
        const it = queueItems[i];
        const payloadStr = it.payload.replace(/'/g, "''");
        const nameStr = it.product_slug ? it.product_slug.replace(/'/g, "''") : 'NULL';
        const catStr = it.category_slug ? it.category_slug.replace(/'/g, "''") : 'NULL';
        const jidStr = it.group_jid ? `'${it.group_jid}'` : 'NULL';

        sql += `INSERT OR IGNORE INTO whatsapp_dispatch_queue (channel, target_ref, group_jid, product_id, product_slug, category_slug, payload, status, available_after) VALUES ('${it.channel}', '${it.target_ref}', ${jidStr}, '${it.product_id}', '${nameStr}', '${catStr}', '${payloadStr}', 'pending', '${it.available_after}');\n`;
        
        currentBatchCount++;
        if (currentBatchCount >= BATCH_SIZE) {
            fs.writeFileSync('mass_enqueue_temp.sql', sql);
            console.log(`Executing batch of ${currentBatchCount} items...`);
            try {
                execSync(`pnpm wrangler d1 execute redebrasil-db --remote --file=mass_enqueue_temp.sql --yes`, { maxBuffer: 25 * 1024 * 1024 });
                totalEnqueued += currentBatchCount;
            } catch(e) { console.log('Batch error (continuing):', e.message); }
            sql = '';
            currentBatchCount = 0;
        }
    }

    if (sql) {
        fs.writeFileSync('mass_enqueue_temp.sql', sql);
        console.log(`Executing final batch of ${currentBatchCount} items...`);
        execSync(`pnpm wrangler d1 execute redebrasil-db --remote --file=mass_enqueue_temp.sql --yes`, { maxBuffer: 25 * 1024 * 1024 });
        totalEnqueued += currentBatchCount;
    }

    console.log(`\nDONE! Total items enqueued: ${totalEnqueued}`);
    console.log(`Total items skipped (already sent): ${totalSkipped}`);
}

run();
