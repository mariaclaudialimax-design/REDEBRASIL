import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
dotenv.config()

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

async function check() {
  const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers()
  if (authError) {
    console.error('Auth Error:', authError)
    return
  }

  const { data: profiles, error: profileError } = await supabase.from('profiles').select('*')
  if (profileError) {
    console.error('Profile Error:', profileError)
    return
  }

  console.log('--- AUTH USERS ---')
  console.log('Count:', authUsers.users.length)
  authUsers.users.forEach(u => console.log(`- ${u.email} (${u.id})`))

  console.log('\n--- PROFILES ---')
  console.log('Count:', profiles.length)
  profiles.forEach(p => console.log(`- ${p.email || 'NO EMAIL'} / ${p.full_name} (${p.id}) [Role: ${p.role}]`))
}

check()
