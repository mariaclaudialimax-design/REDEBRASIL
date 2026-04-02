import { getPublicWhatsappGroups, json } from './_whatsapp-admin.js';

export async function onRequestGet(context) {
  const { env } = context;

  try {
    const groups = await getPublicWhatsappGroups(env);
    return new Response(JSON.stringify({ groups }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    console.error('public-whatsapp-groups GET error:', error);
    return json({ error: error.message || 'Falha ao carregar grupos publicos.' }, 500);
  }
}
