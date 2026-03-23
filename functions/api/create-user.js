import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  
  try {
    const { email, password, full_name, role } = await request.json();

    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
      return new Response(JSON.stringify({ error: 'Configuração do servidor ausente.' }), { status: 500 });
    }

    // Creating a supabase client with the service role key (Admin privileges)
    const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    // 1. Create the user in Auth
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role }
    });

    if (authError) {
      console.error('Auth Error:', authError);
      return new Response(JSON.stringify({ error: authError.message }), { status: 400 });
    }

    // 2. Insert into profiles table (already handled by triggers usually, but we make sure)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: authUser.user.id,
        full_name,
        role: role || 'user'
      });

    if (profileError) {
      console.error('Profile Error:', profileError);
      // We don't fail if only the profile fails, as the user is already in Auth
    }

    return new Response(JSON.stringify({ success: true, user: authUser.user }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Unexpected server error:', err);
    return new Response(JSON.stringify({ error: 'Erro inesperado no servidor.' }), { status: 500 });
  }
}
