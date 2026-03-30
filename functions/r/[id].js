import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const productId = params.id; // Formato: /r/[id]

  if (!productId) {
    return new Response('Produto não especificado.', { status: 400 });
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    // 1. Buscar produto do banco
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('affiliate_url, product_link, name, price, coupon_code, platform')
      .eq('id', productId)
      .single();

    if (productError || !product) {
       // Tenta busca parcial (se for ID encurtado)
       const { data: p2 } = await supabase
         .from('products')
         .select('affiliate_url, product_link, name, price, coupon_code, platform')
         .ilike('id', `${productId}%`)
         .limit(1)
         .maybeSingle();
         
       if (!p2) return new Response('Produto não encontrado.', { status: 404 });
       // Redireciona para o link direto como fallback
       return Response.redirect(p2.affiliate_url || p2.product_link, 302);
    }

    // 2. Renderizar Página de Redirecionamento Estilizada (Melhor para CAPI/Pixels)
    const targetUrl = product.affiliate_url || product.product_link;
    
    // HTML de carregamento rápido com contador
    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Redirecionando - Rede Brasil Ofertas</title>
          <meta name="robots" content="noindex, nofollow">
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
              @keyframes progress { 0% { width: 0%; } 100% { width: 100%; } }
              .bar { animation: progress 3s linear forwards; }
          </style>
      </head>
      <body class="bg-gray-50 flex items-center justify-center min-h-screen p-4 font-sans">
          <div class="max-w-md w-full bg-white rounded-[2.5rem] p-10 shadow-2xl border border-gray-100 text-center animate-in fade-in zoom-in duration-500">
              <div class="mb-8 flex justify-center">
                  <div class="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center">
                      <svg class="w-8 h-8 text-primary-dark" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                  </div>
              </div>
              
              <h1 class="text-2xl font-black text-slate-900 mb-4 tracking-tighter">Buscando sua Oferta...</h1>
              <p class="text-slate-500 text-sm mb-10 font-medium">Estamos te levando para a melhor <br> promoção da <strong>${product.platform || 'Parceira'}</strong>.</p>
              
              <div class="bg-gray-50 rounded-2xl p-6 mb-8 border border-gray-100">
                  <h2 class="text-sm font-bold text-slate-800 line-clamp-2 leading-snug mb-3">${product.name}</h2>
                  ${product.price ? `<p class="text-xl font-black text-primary-dark">R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>` : ''}
                  ${product.coupon_code ? `<div class="mt-4 p-2 bg-yellow-100 border-2 border-dashed border-yellow-400 rounded-xl text-xs font-black text-yellow-800 uppercase tracking-widest">CUPOM: ${product.coupon_code}</div>` : ''}
              </div>

              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-8">
                  <div class="h-full bg-primary-dark bar rounded-full"></div>
              </div>

              <a href="${targetUrl}" class="inline-flex items-center gap-2 text-primary-dark font-black text-xs uppercase tracking-widest hover:underline">
                  Ir agora <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
              </a>
          </div>

          <script>
              // Redirecionamento automático após 3 segundos
              setTimeout(() => {
                  window.location.href = "${targetUrl}";
              }, 3000);
          </script>
      </body>
      </html>
    `;

    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=UTF-8',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    });

  } catch (err) {
    console.error('Redirect Error:', err);
    // Fallback silencioso se o DB falhar
    return new Response('Redirecionando...', { status: 302, headers: { Location: 'https://redebrasilofertas.com.br' } });
  }
}
