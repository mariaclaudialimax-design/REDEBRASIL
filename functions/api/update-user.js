import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  
  try {
    const { id, email, password, full_name, role, username } = await request.json();

    if (!id) return new Response(JSON.stringify({ error: 'ID do usuário ausente.' }), { status: 400 });

    const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // 1. Update Auth (Email/Password)
    const updateData = {};
    if (email) updateData.email = email;
    if (password) updateData.password = password;
    if (full_name || role || username) {
      updateData.user_metadata = { full_name, role, username };
    }

    if (Object.keys(updateData).length > 0) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, updateData);
      if (authError) return new Response(JSON.stringify({ error: authError.message }), { status: 400 });
    }

    // 2. Update Profile Table
    const profileUpdate = {};
    if (full_name !== undefined) profileUpdate.full_name = full_name;
    if (role !== undefined) profileUpdate.role = role;
    if (username !== undefined) profileUpdate.username = username;
    
    // We already have email in profiles usually, but let's be careful
    if (email) profileUpdate.email = email;

    if (Object.keys(profileUpdate).length > 0) {
      const { error: profileError } = await supabaseAdmin
        .from('profiles')
        .update(profileUpdate)
        .eq('id', id);
        
      if (profileError) console.error('Profile Update Error:', profileError);
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Update User Error:', err);
    return new Response(JSON.stringify({ error: 'Erro inesperado.' }), { status: 500 });
  }
}
