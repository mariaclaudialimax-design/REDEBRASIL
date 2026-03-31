import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { bannerData, id } = await request.json();

    let result;
    if (id) {
      result = await supabase.from('banners').update(bannerData).eq('id', id).select().single();
    } else {
      result = await supabase.from('banners').insert([bannerData]).select().single();
    }

    if (result.error) throw result.error;

    return new Response(JSON.stringify({ success: true, banner: result.data }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Save Banner Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }
}

