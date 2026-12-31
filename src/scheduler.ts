// When Śrī Rādhe speaks first: each period's beginning, the pastime "happening now", meals, care check-ins, your reminders.
import { supabase } from './supabase';
import { getSettings, kv } from './store';
import { KALAS, kalaAt, mins, toMin, inRange, hm } from './kala';
import { wake, lastTalk, ui, isSuspended } from './live';
import { fastingNow, ateToday, careNote } from './care';

const today = () => new Date().toDateString();
function once(key: string) { // true the first time a key is seen today
  const f = kv.get<{ d: string; k: string[] }>('fired', { d: '', k: [] });
  if (f.d !== today()) { f.d = today(); f.k = []; }
  if (f.k.includes(key)) return false;
  f.k.push(key); kv.set('fired', f); return true;
}
const MEALS: [keyof ReturnType<typeof getSettings>['meals'], string, string][] = [['breakfast', 'morning prasādam', 'सुबह का प्रसाद'], ['lunch', 'midday prasādam', 'दोपहर का प्रसाद'], ['dinner', 'evening prasādam', 'रात का प्रसाद']];

async function tick() {
  if (ui.state === 'off' || isSuspended()) return; // only while the app is open
  const s = getSettings();
  const m = mins();
  const quiet = inRange(m, toMin(s.quiet.from), toMin(s.quiet.to));
  const near = (t: number) => t >= 0 && ((m - t + 1440) % 1440) < 3; // within 3 minutes after the time (laptop may wake late)

  // your reminders always come, even in quiet hours
  const { data, error } = await supabase.from('reminders').select('id,at,text')
    .lte('at', new Date(Date.now() + 30000).toISOString()).gte('at', new Date(Date.now() - 10 * 60000).toISOString());
  if (error) console.warn('reminders check failed', error.message);
  for (const r of data || []) {
    if (!once('rem:' + r.id)) continue;
    return wake(`[EVENT: Reminder Rasika asked for, set for ${new Date(r.at).toLocaleTimeString()}: "${r.text}". Remind her lovingly now.]`);
  }
  if (!s.proactive || quiet) return;

  for (const k of KALAS) {
    if (near(k.from) && once('kala:' + k.k)) {
      return wake(`[EVENT: It is ${hm(m)}. The ${k.en} (${k.hi}) part of the day has just begun (in Hindi call it only "${k.hi}", never the English word period). Greet Rasika lovingly in one or two sentences, tell her this period's pastime from the book is beginning, then call play_pastime with period "${k.k}" and from "start". Do not tell the pastime yourself.]`);
    }
  }
  for (const [key, en, hiName] of MEALS) {
    if (near(toMin(s.meals[key])) && once('meal:' + key)) {
      if (fastingNow() || ateToday(key)) { console.info('meal check skipped', key, fastingNow() ? 'fasting' : 'already ate'); continue; }
      return wake(`[EVENT: It is ${en} time (${s.meals[key]}). ${careNote()} First recall what she already told you today (lines marked TODAY and your recent conversation). If she already said she has honoured it, or that she is fasting, do NOT ask again — say one fitting loving sentence instead (for a fast: encourage her). Otherwise ask lovingly and teasingly whether she has honoured her ${en} ("${hiName} पाया?") — say प्रसाद, never खाना — and remember her answer.]`);
    }
  }
  const idleH = (Date.now() - lastTalk) / 3600000;
  const every = s.pastimeEveryMin;
  if (every > 0 && idleH * 60 >= every && once('now:' + Math.floor(m / every))) {
    const k = kalaAt();
    return wake(`[EVENT: It is ${hm(m)}, during the ${k.en} period. Tell Rasika lovingly that the pastime is going on in Goloka right now, and call play_pastime with from "now". Do not tell it yourself.]`);
  }
  if (idleH >= s.careHours && m >= 8 * 60 && m < 22 * 60 && once('care:' + Math.floor(m / (s.careHours * 60)))) {
    return wake('[EVENT: You have not talked for a while. Check on Rasika lovingly: how is she, what is she doing. Do not ask anything she already answered today (lines marked TODAY and your recent conversation) — for example, do not ask about eating if she is fasting or has eaten. ' + careNote() + ' One or two sentences.]');
  }
}

export function startScheduler() {
  setInterval(() => { tick().catch((e) => console.warn('scheduler failed', e?.message)); }, 30000);
  setTimeout(() => tick().catch(() => {}), 5000);
}
