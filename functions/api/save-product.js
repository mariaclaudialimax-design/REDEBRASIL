import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productData, id, whatsapp_notify, telegram_notify } = await request.json();

    // --- CAPTURE REMOTE IMAGE ---
    if (productData.image_url && !productData.image_url.includes(env.SUPABASE_URL)) {
      try {
        const imageRes = await fetch(productData.image_url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        });
        if (imageRes.ok) {
          const blob = await imageRes.blob();
          const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
          const ext = contentType.split('/')[1] || 'jpg';
          const fileName = `remote/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('images')
            .upload(fileName, blob, { contentType, cacheControl: '3600', upsert: true });
          if (!uploadError) {
            const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
            productData.image_url = publicUrl;
          }
        }
      } catch (imgErr) {
        console.error('Failed to capture remote image:', imgErr);
      }
    }

    // --- HELPER: CLEAN TITLE & AI GENERATION ---
    async function getAIEnhancements(rawTitle, rawPrice) {
      let cleanTitle = rawTitle
        .split(' ')
        .filter((word, index, self) => self.indexOf(word) === index) // Remove duplicatas
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      let aiCaption = null;

      if (env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
        try {
          const prompt = `Aja como um especialista em ofertas e Redator de E-commerce super descontraído. 
          Tarefa 1: Limpe o título do produto abaixo para ficar atraente, profissional e curto (máximo 60 caracteres). 
          Tarefa 2: Crie uma legenda curta para WhatsApp (máximo 250 caracteres) com tom engraçado, informal e de "amigo dando a dica", use emojis. 
          Regras Importantes: 
          - NUNCA use as palavras "VIP", "VIPs" ou "Membros". 
          - Foque no benefício/utilidade do produto com humor.
          - Responda APENAS em JSON no formato {"title": "Título Limpo", "caption": "Legenda WhatsApp"}. 
          Produto: ${rawTitle} - R$ ${rawPrice}`;

          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${env.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: "application/json" }
            })
          });
          
          if (res.ok) {
            const aiData = await res.json();
            const textResponse = aiData.candidates[0].content.parts[0].text;
            const parsed = JSON.parse(textResponse);
            if (parsed.title) cleanTitle = parsed.title;
            if (parsed.caption) aiCaption = parsed.caption;
          }
        } catch (aiErr) {
          console.error('AI Enhancement failed:', aiErr);
        }
      } else {
        // Fallback manual: corta títulos gigantescos de Shopee
        if (cleanTitle.length > 80) {
          cleanTitle = cleanTitle.substring(0, 77) + '...';
        }
      }

      return { cleanTitle, aiCaption };
    }

    const { cleanTitle, aiCaption } = await getAIEnhancements(productData.name, productData.price);
    productData.name = cleanTitle;

    // 1. SAVE TO SUPABASE (upsert sempre — funciona para criar e editar)
    const productToSave = id ? { ...productData, id } : productData;

    const { data: product, error: saveError } = await supabase
      .from('products')
      .upsert([productToSave], { onConflict: 'id' })
      .select()
      .single();

    if (saveError) throw saveError;

    // 2. REGENERATE CACHE (Edge KV — opcional, não quebra se ausente)
    try {
      const { data: allProducts } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      const cache = env.PRODUCT_CACHE || env.PRODUCTS_CACHE;
      if (allProducts && cache) {
        await cache.put('all_products', JSON.stringify(allProducts));
        const platforms = ['Amazon', 'Mercado Livre', 'Shopee', 'AliExpress', 'Magalu', 'Samsung'];
        for (const p of platforms) {
          const filtered = allProducts.filter(item => item.platform && item.platform.toLowerCase() === p.toLowerCase());
          await cache.put(`platform_${p.toLowerCase()}`, JSON.stringify(filtered));
        }
        const distinct = Array.from(new Set(allProducts.map(p => p.platform).filter(Boolean)));
        await cache.put('available_platforms', JSON.stringify(distinct));
      }
    } catch (cacheErr) {
      console.error('Cache regeneration failed (non-fatal):', cacheErr);
    }

    // Helper: gera shortLink Shopee
    async function generateShopeeLink(rawUrl, channel) {
      if (!rawUrl || !env.VITE_SHOPEE_APP_ID || !env.SHOPEE_SECRET) return rawUrl;
      try {
        const appId = (env.VITE_SHOPEE_APP_ID || '').trim();
        const secret = (env.SHOPEE_SECRET || '').trim();
        const gqlQuery = `mutation($input: ShortLinkInput!) { generateShortLink(input: $input) { shortLink } }`;
        const variables = { input: { originUrl: rawUrl, subIds: ['redebrasil', channel] } };
        const body = JSON.stringify({ query: gqlQuery, variables });
        const timestamp = Math.floor(Date.now() / 1000);
        const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const sig = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
        const res = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
          },
          body
        });
        const data = await res.json();
        return data.data?.generateShortLink?.shortLink || rawUrl;
      } catch (e) {
        return rawUrl;
      }
    }

    // 3. WHATSAPP (Evolution API)
    let waResult = null;
    if (whatsapp_notify && env.EVOLUTION_API_URL && product) {
      const baseUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
      const productLink = product.platform?.toLowerCase() === 'shopee'
        ? await generateShopeeLink(product.affiliate_url, 'whatsapp')
        : product.affiliate_url;

      const message = aiCaption 
        ? `${aiCaption}\n\n🛒 *Link de compra:*\n${productLink}`
        : `🔥 *${product.name.toUpperCase()}*\n\n` +
          `💰 *Por apenas: R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*\n` +
          (product.old_price > product.price ? `❌ De: ~R$ ${product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}~\n` : '') +
          (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
          `🛒 *Link de compra:*\n${productLink}`;

      try {
        const evolutionUrl = (env.EVOLUTION_API_URL || '').replace(/\/$/, '');
        const waResponse = await fetch(`${evolutionUrl}/message/sendMedia/${encodeURIComponent(env.EVOLUTION_INSTANCE_NAME)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': env.EVOLUTION_API_KEY },
          body: JSON.stringify({
            number: env.EVOLUTION_WA_GROUP_ID,
            mediatype: 'image',
            mimetype: 'image/jpeg',
            caption: message,
            media: product.image_url,
            fileName: `${product.slug || product.id}.jpg`
          })
        });
        const waData = await waResponse.json().catch(() => ({}));
        waResult = { status: waResponse.status, ok: waResponse.ok, data: waData };
        if (!waResponse.ok) console.error('WhatsApp error:', waData);
      } catch (waErr) {
        console.error('Failed to send WhatsApp:', waErr);
        waResult = { error: waErr.message };
      }
    }

    // 4. TELEGRAM
    let tgResult = null;
    const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();

    if (telegram_notify && settings?.telegram_bot_token && settings?.telegram_chat_id && product) {
      const productLink = product.platform?.toLowerCase() === 'shopee'
        ? await generateShopeeLink(product.affiliate_url, 'telegram')
        : product.affiliate_url;

      const tgMessage = `🔥 *${product.name.toUpperCase()}*\n\n` +
        `💰 *Por apenas: R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*\n` +
        (product.old_price > product.price ? `❌ De: R$ ${product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` : '') +
        (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
        `✅ *Compre aqui:* ${productLink}`;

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
        if (!tgResponse.ok) console.error('Telegram error:', tgData);
      } catch (tgErr) {
        console.error('Failed to send Telegram:', tgErr);
        tgResult = { error: tgErr.message };
      }
    }

    return new Response(JSON.stringify({
      success: true,
      product,
      whatsapp: waResult,
      telegram: tgResult,
      ai_enhanced: !!aiCaption // Informa se a IA funcionou ou não
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Save Product Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
