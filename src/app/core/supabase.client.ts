import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const ROOMIGO_SUPABASE_URL = 'https://abqlgdkulypnliyvregg.supabase.co';
// Clave pública de Supabase: no es un secreto y está restringida por RLS.
export const ROOMIGO_SUPABASE_ANON_KEY = 'sb_publishable_seMLl7rACiXDOLGWDKMoEQ_l4hmrcJE';

declare global {
  interface Window { __ROOMIGO_SUPABASE_ANON_KEY__?: string; }
}

function publicAnonKey(): string {
  if (typeof window === 'undefined') return 'missing-public-anon-key';
  return window.__ROOMIGO_SUPABASE_ANON_KEY__ || localStorage.getItem('ROOMIGO_SUPABASE_ANON_KEY') || ROOMIGO_SUPABASE_ANON_KEY;
}

export const supabase: SupabaseClient = createClient(ROOMIGO_SUPABASE_URL, publicAnonKey(), {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
