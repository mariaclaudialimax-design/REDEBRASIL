import { getPublicWhatsappGroups, json } from './_whatsapp-admin.js';

export async function onRequestGet(context) {
  const { env } = context;

  try {
    const groups = await getPublicWhatsappGroups(env);
    return json({ groups });
  } catch (error) {
    console.error('public-whatsapp-groups GET error:', error);
    return json({ error: error.message || 'Falha ao carregar grupos publicos.' }, 500);
  }
}
