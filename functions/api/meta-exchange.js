export async function onRequestPost({ request, env }) {
  try {
    const { shortToken } = await request.json();
    
    // Pegar credenciais das variáveis de ambiente ou passar no body (body é mais dinâmico se vier do admin)
    const appId = env.VITE_META_APP_ID;
    const appSecret = env.META_APP_SECRET;

    if (!appId || !appSecret) {
      return new Response(JSON.stringify({ error: 'Configurações da Meta ausentes no servidor.' }), { status: 400 });
    }

    // Chamada oficial da Meta para trocar o token (Token Exchange)
    const metaUrl = `https://graph.facebook.com/v19.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${shortToken}`;

    const response = await fetch(metaUrl);
    const data = await response.json();

    if (data.error) {
      return new Response(JSON.stringify({ error: data.error.message }), { status: 400 });
    }

    // Data conterá access_token (long-lived) e expires_in
    return new Response(JSON.stringify({ 
      longLivedToken: data.access_token,
      expiresIn: data.expires_in
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
