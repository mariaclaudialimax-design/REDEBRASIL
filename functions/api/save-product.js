import { createClient } from '@supabase/supabase-js';
import { CATEGORY_PROMPT, normalizeCategory, resolveCategory } from './category-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productData, id, whatsapp_notify, telegram_notify } = await request.json();

    // --- CAPTURE REMOTE IMAGE ---
    if (productData.image_url && !productData.image_url.includes(env.SUPABASE_URL) && !productData.image_url.includes('pub-')) {
      try {
        const imageRes = await fetch(productData.image_url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        });
        
        if (imageRes.ok) {
          const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
          const ext = contentType.split('/')[1] || 'jpg';
          const arrayBuffer = await imageRes.arrayBuffer();
          const fileName = `remote/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

          // 🚀 1. Tentar Cloudflare R2 primeiro (Custo Zero!)
          if (env.IMAGES_BUCKET && env.R2_PUBLIC_DOMAIN) {
             await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
                httpMetadata: { contentType: contentType }
             });
             productData.image_url = `${env.R2_PUBLIC_DOMAIN.replace(/\/$/, '')}/${fileName}`;
             console.log('[R2] Imagem capturada com sucesso no Cloudflare!');
          } 
          // 🛡️ 2. Fallback para Supabase se o R2 não estiver configurado
          else {
             const blob = new Blob([arrayBuffer], { type: contentType });
             const { error: uploadError } = await supabase.storage
               .from('images')
               .upload(fileName, blob, { contentType, cacheControl: '3600', upsert: true });
             
             if (!uploadError) {
               const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
               productData.image_url = publicUrl;
               console.log('[Supabase] Imagem capturada (Fallback ativo).');
             }
          }
        }
      } catch (imgErr) {
        console.error('Failed to capture remote image:', imgErr);
      }
    }

    // --- HELPER: GERAR CAPTION EM TEMPO REAL (sempre respeita settings atuais) ---
    async function generateCaption(title, price, settings, apiKeys) {
      if (!apiKeys || apiKeys.length === 0) return null;
      
      for (const keyObj of apiKeys) {
        try {
          let captionInstruction;
          if (settings?.ai_caption_jokes === true) {
            captionInstruction = "Crie uma legenda com gancho informal, emojis e bom humor para WhatsApp.";
          } else {
            captionInstruction = "Crie apenas uma frase séria, curta e direta. SEM piadas, SEM emojis excessivos, SEM ganchos.";
          }
          if (settings?.ai_eco_mode) captionInstruction += " Seja extremamente breve.";

          const prompt = `Responda JSON {"caption":"..."}. ${captionInstruction}. Produto: ${title} - R$ ${price}`;

          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { response_mime_type: "application/json" }
            })
          });
          if (res.ok) {
            const aiData = await res.json();
            const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
            await supabase.from('ai_keys').update({ usage_count: (keyObj.usage_count || 0) + 1, last_used_at: new Date().toISOString() }).eq('id', keyObj.id);
            return parsed.caption || null;
          } else if (res.status === 429) {
            await supabase.from('ai_keys').update({ status: 'quota_hit', last_error_at: new Date().toISOString() }).eq('id', keyObj.id);
          }
        } catch (e) { console.error('Caption Gen fail:', e); }
      }
      return null;
    }

    // --- HELPER: LIMPAR TÍTULO & CATEGORIA (usa cache) ---
    async function getAIEnhancements(rawTitle, rawPrice) {
      const inputHash = rawTitle.toLowerCase().trim();
      
      // 1. Verificar cache para título e categoria
      const { data: cached } = await supabase.from('ai_cache').select('*').eq('input_hash', inputHash).single();
      if (cached) {
        return {
          cleanTitle: cached.clean_title,
          aiCategory: normalizeCategory(cached.ai_category) || null
        };
      }

      // 2. Buscar configs e chaves
      const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
      const { data: dbKeys } = await supabase.from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });
      const apiKeys = dbKeys || [];

      let cleanTitle = rawTitle;
      let aiCategory = null;

      if (apiKeys.length > 0) {
        for (const keyObj of apiKeys) {
          try {
            let instructions = [];
            if (settings?.ai_correct_titles) instructions.push("Limpe o nome do produto (máx 50 carac)");
            if (settings?.ai_auto_category) instructions.push(`Categorize em: ${CATEGORY_PROMPT}`);

            if (instructions.length === 0) break;

            const prompt = `Responda JSON {"title":"...", "category":"..."}. Instruções: ${instructions.join(". ")}. Produto: ${rawTitle} - R$ ${rawPrice}`;

            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { response_mime_type: "application/json" }
              })
            });
            
            if (res.ok) {
              const aiData = await res.json();
              const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
              cleanTitle = parsed.title || rawTitle;
              aiCategory = normalizeCategory(parsed.category) || null;
              
              // Salvar no cache (sem caption!)
              await supabase.from('ai_cache').insert({
                input_hash: inputHash,
                original_title: rawTitle,
                clean_title: cleanTitle,
                ai_category: aiCategory
              });

              await supabase.from('ai_keys').update({ usage_count: (keyObj.usage_count || 0) + 1, last_used_at: new Date().toISOString() }).eq('id', keyObj.id);
              break; 
            } else if (res.status === 429) {
              await supabase.from('ai_keys').update({ status: 'quota_hit', last_error_at: new Date().toISOString() }).eq('id', keyObj.id);
            }
          } catch (e) { console.error('IA fail:', e); }
        }
      }

      return { cleanTitle, aiCategory };
    }

    const { cleanTitle, aiCategory } = await getAIEnhancements(productData.name, productData.price);
    productData.name = cleanTitle;
    productData.category = aiCategory || resolveCategory(productData);

    // Gerar caption em tempo real (sempre respeita configurações atuais)
    const { data: currentSettings } = await supabase.from('settings').select('*').eq('id', 'global').single();
    const { data: activeKeys } = await supabase.from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });
    const aiCaption = await generateCaption(cleanTitle, productData.price, currentSettings, activeKeys || []);

    // 1. SAVE TO SUPABASE (upsert sempre — funciona para criar e editar)
    const productToSave = id ? { ...productData, id } : productData;

    const { data: product, error: saveError } = await supabase
      .from('products')
      .upsert([productToSave], { onConflict: 'id' })
      .select()
      .single();

    if (saveError) throw saveError;

    // 2. CACHE MANAGEMENT (Edge CDN via Headers)
    // REMOVIDO: Regeneração manual de KV para economizar cota de escritas diárias (1k/dia Free)
    // O sistema agora depende de Cache-Control headers e CDN nativo do Cloudflare.
    console.log('[Cache] KV Update skipped purposefully to save daily quota.');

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

      // Monta a mensagem com estrutura fixa + IA como "tempero" super curto
      const message = (aiCaption ? `${aiCaption}\n\n` : '') +
        `🔥 *${product.name.toUpperCase()}*\n\n` +
        `💰 *VALOR:* *R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*\n` +
        (product.old_price > product.price ? `❌ De: ~R$ ${product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}~\n` : '') +
        (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
        `\n🛒 *Compre aqui:*\n${productLink}`;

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
