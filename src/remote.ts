// Phone → laptop remote. The phone writes a command into Supabase (table remote_commands, see supabase/remote.sql);
// the laptop app hears it at once and does it, speaking through the laptop speakers.
import { supabase } from './supabase';
import { isElectron } from './store';
import { voiceBusy, micRunning, restartMic } from './audio';
import { micRedirect, phoneAudio } from './live';

export type RemoteCmd = 'open' | 'say' | 'pastime' | 'pause' | 'stopall' | 'resume' | 'talk' | 'back' | 'music' | 'reply' | 'discuss' | 'dsay' | 'dstop';
type Row = { id: number; cmd: RemoteCmd; arg: string | null; created_at: string; done_at: string | null };
const bridge = (): { hidden: boolean; show: () => void; wait?: () => void; setHelper: (on: boolean) => void; helperOn: () => Promise<boolean> } | undefined => (window as any).sriRadhe;

export const helper = {
  available: () => !!bridge(),
  hidden: () => !!bridge()?.hidden,
  show: () => bridge()?.show(),
  wait: () => bridge()?.wait?.(),
  set: (on: boolean) => bridge()?.setHelper(on),
  get: async () => { try { return (await bridge()?.helperOn()) === true; } catch { return false; } },
};

// ---- phone side: send a command; resolves to whether the laptop took it within 8 s
export async function sendRemote(cmd: RemoteCmd, arg = ''): Promise<'done' | 'sent' | string> {
  const a = arg.replace(/\s+/g, ' ').trim().slice(0, 500); // bounds: 500 characters
  const { data, error } = await supabase.from('remote_commands').insert({ cmd, arg: a || null }).select('id').single();
  if (error || !data) { console.warn('remote send failed', error?.message); return error?.message || 'send failed'; }
  for (let i = 0; i < 16; i++) { // wait up to 8 s for the laptop to mark it done
    await new Promise((r) => setTimeout(r, 500));
    const { data: d } = await supabase.from('remote_commands').select('done_at').eq('id', data.id).single();
    if (d?.done_at) return 'done';
  }
  return 'sent';
}

// ---- phone side: where is the laptop reading? → { key, ch, i } or null
// shortcut: rides on the allowed 'music' and 'reply' commands, so no Supabase change is needed
export async function askWhere(): Promise<{ key: string; ch: number; i: number } | null> {
  const { data, error } = await supabase.from('remote_commands').insert({ cmd: 'music', arg: 'where' }).select('id').single();
  if (error || !data) { console.warn('ask where failed', error?.message); return null; }
  for (let n = 0; n < 12; n++) { // bounds: 6 s
    await new Promise((r) => setTimeout(r, 500));
    const { data: rows } = await supabase.from('remote_commands').select('arg').eq('cmd', 'reply').gt('id', data.id).like('arg', '⟦pos⟧%').order('id', { ascending: false }).limit(1);
    const a = rows?.[0]?.arg as string | undefined;
    if (a !== undefined) { const [key, ch, i] = a.slice(5).split('|'); return key && Number.isFinite(+ch) && Number.isFinite(+i) ? { key, ch: +ch, i: +i } : null; }
  }
  return null;
}
// laptop side: answer with the line being read now (empty when nothing is being read)
export async function sendWhere(key: string, ch: number, i: number, reading: boolean) {
  const { error } = await supabase.from('remote_commands').insert({ cmd: 'reply', arg: reading ? `⟦pos⟧${key}|${ch}|${i}` : '⟦pos⟧', done_at: new Date().toISOString() });
  if (error) console.warn('send where failed', error.message);
}

// ---- laptop side
let started = false;
let phoneAt = 0; // when the phone last sent something; answers go back to the phone for 15 minutes after that
export async function sendReply(text: string, who: string) {
  if (!isElectron || Date.now() - phoneAt > 15 * 60 * 1000 || !text.trim()) return;
  // the answer goes to the phone only after it has finished playing here, so the two never talk over each other
  for (let i = 0; i < 600 && voiceBusy(); i++) await new Promise((r) => setTimeout(r, 100)); // bounds: 60 s
  const t = `${who}: ${text.replace(/\s+/g, ' ').trim()}`;
  const parts = t.match(/.{1,480}(\s|$)/g)?.slice(0, 4) || [t.slice(0, 480)]; // bounds: 4 rows of 480 characters
  for (const p of parts) {
    const { error } = await supabase.from('remote_commands').insert({ cmd: 'reply', arg: p.trim(), done_at: new Date().toISOString() });
    if (error) { console.warn('reply to phone failed', error.message); return; }
  }
}
// phone side: the conversation (what you sent and what they answered), last 30 minutes, then live
export type ChatRow = { id: number; cmd: RemoteCmd; arg: string | null; created_at: string };
export function watchChat(onRows: (rows: ChatRow[]) => void): () => void {
  let rows: ChatRow[] = [];
  const push = (r: ChatRow) => { if (r.cmd !== 'say' && r.cmd !== 'reply' && r.cmd !== 'dsay') return; if ((r.arg || '').startsWith('⟦pos⟧')) return; /* reading-position notes are not chat */ if (rows.some((x) => x.id === r.id)) return; rows = [...rows, r].slice(-60); onRows(rows); }; // bounds: 60
  supabase.from('remote_commands').select('id,cmd,arg,created_at').in('cmd', ['say', 'reply', 'dsay']).gte('created_at', new Date(Date.now() - 30 * 60 * 1000).toISOString()).order('id')
    .then(({ data, error }) => { if (error) console.warn('chat load failed', error.message); for (const r of (data || []) as ChatRow[]) push(r); });
  const ch = supabase.channel('remote-chat').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'remote_commands' }, (p: any) => push(p.new as ChatRow)).subscribe();
  return () => { supabase.removeChannel(ch); };
}
const seen = new Set<number>(); // bounds: trimmed to the last 200
export function startRemote(run: (cmd: RemoteCmd, arg: string) => Promise<void> | void) {
  if (!isElectron || started) return;
  started = true;
  const waiting = helper.hidden();
  const handle = async (r: Row) => {
    if (seen.has(r.id) || r.done_at || r.cmd === 'reply') return; // replies are the laptop's own answers, for the phone
    phoneAt = Date.now();
    if (waiting && r.cmd !== 'open') { seen.add(r.id); run(r.cmd, r.arg || ''); return; } // hidden helper: just open the app; the app does this command itself
    if (Date.now() - new Date(r.created_at).getTime() > 3 * 60 * 1000) return; // old commands are not done any more
    seen.add(r.id); if (seen.size > 200) seen.delete(seen.values().next().value as number);
    // take it first (mark done), so it is never done twice
    const { error } = await supabase.from('remote_commands').update({ done_at: new Date().toISOString() }).eq('id', r.id).is('done_at', null);
    if (error) { console.warn('remote mark failed', error.message); return; }
    console.info('remote', r.cmd, r.arg || '');
    try { await run(r.cmd, r.arg || ''); } catch (e: any) { console.warn('remote command failed', r.cmd, e?.message); }
  };
  // commands sent in the last 3 minutes that were waiting (e.g. while the app was opening)
  supabase.from('remote_commands').select('*').is('done_at', null).gte('created_at', new Date(Date.now() - 3 * 60 * 1000).toISOString()).order('id')
    .then(({ data, error }) => { if (error) console.warn('remote: table missing? run supabase/remote.sql', error.message); for (const r of (data || []) as Row[]) handle(r); });
  // live talk from the phone: its microphone sound comes on a private-named channel of this account
  supabase.auth.getUser().then(({ data }) => {
    const uid = data.user?.id; if (!uid) return;
    let opened = false;
    supabase.channel(`sr-mic-${uid}`).on('broadcast', { event: 'mic' }, (p: any) => {
      const a = String(p.payload?.a || ''); if (!a || a.length > 40000) return; // bounds: one short piece of sound
      phoneAt = Date.now();
      if (waiting) { if (!opened) { opened = true; helper.show(); } return; } // hidden helper: your voice opens the app
      phoneAudio(a, Number(p.payload?.l) || 0);
    }).subscribe((st) => console.info('phone microphone channel', st));
  });
  supabase.channel('remote-commands')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'remote_commands' }, (p: any) => handle(p.new as Row))
    .subscribe((st) => console.info('remote listener', st));
  // the hidden helper also looks every 4 s, in case the live connection dropped while it waited
  if (waiting) setInterval(() => {
    supabase.from('remote_commands').select('*').is('done_at', null).gte('created_at', new Date(Date.now() - 2 * 60 * 1000).toISOString()).order('id').limit(5)
      .then(({ data, error }) => { if (error) { console.warn('remote poll failed', error.message); return; } for (const r of (data || []) as Row[]) handle(r); });
  }, 4000);
}

// phone side: talk live — this phone's microphone goes straight to Śrī Rādhe on the laptop
export async function startPhoneMic(onLevel: (l: number) => void): Promise<(() => void) | string> {
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id; if (!uid) return 'not signed in';
  if (!micRunning()) { const e = await restartMic(); if (e) return e; }
  const ch = supabase.channel(`sr-mic-${uid}`);
  await new Promise<void>((res) => { const t = setTimeout(res, 5000); ch.subscribe((st) => { if (st === 'SUBSCRIBED') { clearTimeout(t); res(); } }); });
  let sent = 0;
  micRedirect((b64, level) => {
    onLevel(level);
    ch.send({ type: 'broadcast', event: 'mic', payload: { a: b64, l: level } }).catch(() => { if (sent++ % 50 === 0) console.warn('phone mic send failed'); });
  });
  return () => { micRedirect(null); onLevel(0); supabase.removeChannel(ch); };
}
