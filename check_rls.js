import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
dotenv.config()

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)

async function checkRLS() {
  const { data, error } = await supabase.from('profiles').select('*')
  if (error) {
    console.error('RLS Error:', error)
  } else {
    console.log('Result with Anon Key:', data.length, 'profiles found')
    data.forEach(p => console.log(`- ${p.email}`))
  }
}

checkRLS()
