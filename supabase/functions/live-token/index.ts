// Gives the signed-in owner a short-lived token for one live voice session with Śrī Rādhe.
// The Gemini key never leaves Supabase. Tries newer live models first; the app asks for the next if one fails.
import { createClient } from 'npm:@supabase/supabase-js@2';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
async function owner(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!token) return 'Not signed in';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return 'Not signed in';
  const allowed = (Deno.env.get('OWNER_EMAIL') || '').toLowerCase();
  if (!allowed || data.user.email?.toLowerCase() !== allowed) return 'This account is not allowed';
  return null;
}
const MODELS = [...new Set([Deno.env.get('LIVE_MODEL'), 'gemini-3.1-flash-live-preview', 'gemini-2.5-flash-native-audio-preview-12-2025'].filter(Boolean) as string[])];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const no = await owner(req); if (no) return json({ error: no }, 401);
  const key = Deno.env.get('GEMINI_API_KEY'); if (!key) return json({ error: 'GEMINI_API_KEY is not set' }, 500);
  let i = 0;
  try { i = Math.max(0, Math.min(20, Number((await req.json()).i) || 0)); } catch { /* no body: first model */ }
  if (i >= MODELS.length) return json({ error: 'No live voice model available' }, 404);
  const model = MODELS[i];
  const now = Date.now();
  const body = JSON.stringify({
    uses: 1,
    expireTime: new Date(now + 30 * 60000).toISOString(),       // the session may talk for 30 minutes, then resumes with a new token
    newSessionExpireTime: new Date(now + 2 * 60000).toISOString(), // must connect within 2 minutes
    liveConnectConstraints: { model: `models/${model}` },
  });
  let last = '';
  for (const ver of ['v1beta', 'v1alpha']) {
    const r = await fetch(`https://generativelanguage.googleapis.com/${ver}/auth_tokens`, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(15000) })
      .catch((e) => { console.error('token fetch', ver, String(e)); return null; });
    if (!r) continue;
    if (!r.ok) { last = `${r.status} ${(await r.text()).slice(0, 200)}`; console.error('token', ver, model, last); continue; }
    const j = await r.json();
    if (!j.name) { last = 'no token name'; continue; }
    return json({ token: j.name, model, ver, more: i + 1 < MODELS.length });
  }
  return json({ error: `Token failed: ${last}` }, 502);
});
