import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { env } = context;

  try {
    const version = await bumpProductsCacheVersion(env);
    return new Response(
      JSON.stringify({
        success: true,
        version: version || null,
        message: 'Cache de produtos invalidado.',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error?.message || 'Falha ao invalidar cache de produtos.',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      },
    );
  }
}
