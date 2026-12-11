import {createClient, type SupabaseClient} from '@supabase/supabase-js';
let db:SupabaseClient | undefined;
export function getClient():SupabaseClient|null {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 return url && key ? db ??= createClient(url,key) : null;
}
