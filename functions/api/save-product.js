import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productData, id, whatsapp_notify, telegram_notify } = await request.json();

    // --- PRO-TIP: AUTOMATIC REMOTE IMAGE CAPTURE ---
    // If the image is external (from Shopee, Amazon, etc), we download it to our Supabase Storage
    // This provides control, avoids hotlinking issues, and improves SEO/Performance.
    if (productData.image_url && !productData.image_url.includes(env.SUPABASE_URL)) {
      try {
        const imageRes = await fetch(productData.image_url, {
           headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });
        
        if (imageRes.ok) {
           const blob = await imageRes.blob();
           const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
           
           // Extract extension or use default
           const ext = contentType.split('/')[1] || 'jpg';
           const fileName = `remote/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
           
           const { data: uploadData, error: uploadError } = await supabase.storage
             .from('images')
             .upload(fileName, blob, { contentType, cacheControl: '3600', upsert: true });

           if (!uploadError) {
             const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
             productData.image_url = publicUrl;
             console.log('Image captured and internalized:', publicUrl);
           }
        }
      } catch (imgErr) {
        console.error('Failed to capture remote image:', imgErr);
        // We continue with the external URL as fallback
      }
    }

    // 1. Save to Supabase
    let result;
    if (id) {
      result = await supabase.from('products').update(productData).eq('id', id).select().single();
    } else {
      result = await supabase.from('products').insert([productData]).select().single();
    }

    if (result.error) throw result.error;

    // 2. REGENERATE CACHE (Edge KV)
    const { data: allProducts } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (allProducts && env.PRODUCT_CACHE) {
      await env.PRODUCT_CACHE.put('all_products', JSON.stringify(allProducts));
      
      const platforms = ['Amazon', 'Mercado Livre', 'Shopee', 'AliExpress', 'Magalu', 'Samsung'];
      for (const p of platforms) {
        const platformProducts = allProducts.filter(item => item.platform.toLowerCase() === p.toLowerCase());
        await env.PRODUCT_CACHE.put(`platform_${p.toLowerCase()}`, JSON.stringify(platformProducts));
      }

      const distinctPlatforms = Array.from(new Set(allProducts.map(p => p.platform)));
      await env.PRODUCT_CACHE.put('available_platforms', JSON.stringify(distinctPlatforms));
    }

    // 3. WHATSAPP NOTIFICATION (Evolution API)
    let waResult = null;
    if (whatsapp_notify && env.EVOLUTION_API_URL && result.data) {
      const product = result.data;
      const baseUrl = env.APP_URL || 'https://redebrasilofertas.com.br';
      // Ensure we don't have a trailing slash in baseUrl when joining
      const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
      const productLink = product.affiliate_url;
      
      const message = `🔥 *${product.name.toUpperCase()}*\n\n` +
                      `💰 *Por apenas: R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n` +
                      (product.old_price > product.price ? `❌ De: ~~R$ ${product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}~~\n` : '') +
                      (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
                      `✅ *Compre aqui:* ${productLink}\n\n` +
                      `👉 *Veja todos os achados em:* ${cleanBaseUrl}`;

      try {
        const waResponse = await fetch(`${env.EVOLUTION_API_URL}/message/sendMedia/${env.EVOLUTION_INSTANCE_NAME}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': env.EVOLUTION_API_KEY
          },
          body: JSON.stringify({
            number: env.EVOLUTION_WA_GROUP_ID,
            mediatype: "image",
            mimetype: "image/jpeg",
            caption: message,
            media: product.image_url,
            fileName: `${product.slug || product.id}.jpg`
          })
        });
        
        const waData = await waResponse.json().catch(() => ({}));
        waResult = { status: waResponse.status, ok: waResponse.ok, data: waData };
        
        if (waResponse.ok) {
          console.log('WhatsApp notification sent successfully');
        } else {
          console.error('WhatsApp evolution error:', waData);
        }
      } catch (waErr) {
        console.error('Failed to send WhatsApp notification:', waErr);
        waResult = { error: waErr.message };
      }
    }

    // 4. TELEGRAM NOTIFICATION
    let tgResult = null;
    const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
    
    if (telegram_notify && settings?.telegram_bot_token && settings?.telegram_chat_id && result.data) {
      const product = result.data;
      const baseUrl = env.APP_URL || 'https://redebrasilofertas.com.br';
      const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
      const productLink = product.affiliate_url;
      
      const tgMessage = `🔥 *${product.name.toUpperCase()}*\n\n` +
                        `💰 *Por apenas: R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n` +
                        (product.old_price > product.price ? `❌ De: R$ ${product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}\n` : '') +
                        (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
                        `✅ *Compre aqui:* ${productLink}\n\n` +
                        `👉 *Veja todos os achados em:* ${cleanBaseUrl}`;

      try {
        const tgResponse = await fetch(`https://api.telegram.org/bot${settings.telegram_bot_token}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: settings.telegram_chat_id,
            photo: product.image_url,
            caption: tgMessage,
            parse_mode: 'Markdown'
          })
        });
        
        const tgData = await tgResponse.json().catch(() => ({}));
        tgResult = { status: tgResponse.status, ok: tgResponse.ok, data: tgData };
        
        if (tgResponse.ok) {
          console.log('Telegram notification sent successfully');
        } else {
          console.error('Telegram API error:', tgData);
        }
      } catch (tgErr) {
        console.error('Failed to send Telegram notification:', tgErr);
        tgResult = { error: tgErr.message };
      }
    }

    return new Response(JSON.stringify({ 
      success: true, 
      product: result.data,
      whatsapp: waResult,
      telegram: tgResult
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Save Product Error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
