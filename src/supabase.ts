import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined; // public anon key only, never service_role
export const configured = !!URL && !!KEY;
if (!configured) console.error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing at build time');
export const supabase = createClient(URL || 'https://missing.supabase.co', KEY || 'missing', { auth: { persistSession: true, autoRefreshToken: true } });

// calls one Edge Function; returns the server's error text instead of throwing
export async function fn<T>(name: string, body: unknown): Promise<{ data?: T; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) {
      let msg = error.message;
      try { const j = await (error as any).context?.json(); if (j?.error) msg = j.error; } catch { /* body was not JSON */ }
      console.warn(`[${name}] failed:`, msg);
      return { error: msg };
    }
    return { data: data as T };
  } catch (e: any) {
    console.warn(`[${name}] unreachable:`, e?.message);
    return { error: e?.message || 'Network error' };
  }
}
