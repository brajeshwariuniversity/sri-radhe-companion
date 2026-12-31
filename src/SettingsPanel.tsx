import React, { useEffect, useRef, useState } from 'react';
import { useSettings, setSettings, cleanName, myName } from './store';
import { supabase, fn } from './supabase';
import { CAST, VOICES_F, VOICES_M, gender, voiceOf } from './voices';
import { playClip, stopClip, flushVoice, PHONE } from './audio';
import { BOOKS } from './library';
import { readLive, stopReading } from './castlive';
import { helper } from './remote';
import { sleepNow, languageChanged, nameChanged, setMuted, isMuted } from './live';
import { toMin } from './kala';

const MAIN = ['radhe', 'kasturi', 'vrinda', 'lalita', 'visakha', 'citra', 'indulekha', 'campakalata', 'rangadevi', 'tungavidya', 'sudevi', 'rupa', 'rati', 'tulasi', 'dhanistha', 'kundalata', 'nandimukhi', 'yasoda', 'krsna', 'madhumangala', 'subala', 'balarama', 'nanda'];

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const hi = s.lang === 'hi';
  const [msg, setMsg] = useState('');
  const [donate, setDonate] = useState(false);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(''); // whose full voice list is open
  const [other, setOther] = useState(false); // also show the other group of voices

  const testSeq = useRef(0); // only the newest sample plays; older ones still loading are dropped
  async function test(who: string) {
    const my = ++testSeq.current;
    stopClip(); flushVoice(); stopReading(); // silence whatever is playing first
    const text = hi ? `राधे राधे, ${myName(true)}! मैं कब से तुम्हारी राह देख रही थी… कहाँ ${s.userGender === 'm' ? 'था' : 'थी'} तू?` : `Rādhe Rādhe, ${myName(false)}! I was waiting for you… where were you?`;
    setMsg(hi ? 'आवाज़ आ रही है…' : 'Loading the voice…');
    // the live voice first (same as in the readings, larger free limit); the read-aloud voice only if it fails
    const ok = await readLive(who, text).catch((e) => { console.warn('sample live voice failed', e?.message); return false; });
    if (my !== testSeq.current) return;
    if (ok) return setMsg('');
    const { data, error } = await fn<{ audio: string }>('speak', { text, voice: voiceOf(who), lang: hi ? 'hi' : 'en', mood: 'playful and loving, smiling' });
    if (my !== testSeq.current) return;
    if (error || !data?.audio) return setMsg((hi ? 'नमूना नहीं चल सका: ' : 'Sample could not play: ') + (error || 'voice failed'));
    setMsg('');
    playClip(data.audio);
  }

  function pick(who: string, v: string) {
    setSettings((x) => ({ ...x, voices: { ...x.voices, [who]: v } }));
    if (who === 'radhe') sleepNow(); // her live voice changes on the next wake
    test(who);
  }
  const time = (label: string, val: string, put: (v: string) => void) => (
    <label className="flex items-center justify-between gap-3 py-1">
      <span>{label}</span>
      <input className="w-24 rounded-lg border border-[#F3C6DE] px-2 py-1" defaultValue={val}
        onBlur={(e) => { const v = e.target.value.trim(); if (toMin(v) < 0) { setMsg(hi ? 'समय HH:MM में लिखो' : 'Use HH:MM'); e.target.value = val; } else put(v); }} />
    </label>
  );
  const num = (label: string, val: number, min: number, max: number, step: number, put: (v: number) => void) => (
    <label className="flex items-center justify-between gap-3 py-1">
      <span>{label}</span>
      <input type="number" className="w-24 rounded-lg border border-[#F3C6DE] px-2 py-1" min={min} max={max} step={step} defaultValue={val}
        onBlur={(e) => { const v = Number(e.target.value); if (!(v >= min && v <= max)) { e.target.value = String(val); setMsg(`${min}–${max}`); } else put(v); }} />
    </label>
  );
  // the people of the added books can also be given voices
  const extra = [...new Set(BOOKS.flatMap((b) => [b.narrator, ...Object.keys(b.data.cast || {})]))].filter((w) => !MAIN.includes(w));
  const who = more ? [...MAIN, ...extra] : MAIN.slice(0, 6);

  const [muted, setMutedUi] = useState(isMuted());
  return (
    <div className="fixed inset-0 bg-black/30 flex justify-end z-10" onClick={onClose}>
      <div className="w-full max-w-md h-full overflow-y-auto bg-[#FFEEF7] p-4 text-[#3A1630]" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-xl font-bold text-[#D9127F]">{hi ? 'सेटिंग्स' : 'Settings'}</h2>
          <button className="text-2xl text-[#D9127F]" onClick={onClose}>✕</button>
        </div>
        <button className="w-full rounded-xl bg-[#D9127F] text-white font-semibold py-3 mb-3" onClick={() => setDonate(!donate)}>🙏 {hi ? 'दान करें' : 'Donate'}</button>
        {donate && <Donate hi={hi} />}
        <button className={`w-full rounded-xl border-2 border-[#D9127F] font-semibold py-3 mb-3 ${muted ? 'bg-[#D9127F] text-white' : 'bg-white text-[#D9127F]'}`} onClick={() => { setMuted(!muted); setMutedUi(!muted); }}>
          {muted ? (hi ? '🎙 माइक चालू करो (अभी बन्द है)' : '🎙 Turn the mic on (it is off now)') : (hi ? '🔇 माइक बन्द करो' : '🔇 Turn the mic off')}</button>
        {!!msg && <p className="text-sm text-[#D9127F] mb-2">{msg}</p>}

        <Card title={hi ? 'भाषा' : 'Language'}>
          <div className="flex gap-2">{(['hi', 'en'] as const).map((l) => (
            <Chip key={l} on={s.lang === l} onClick={() => { if (s.lang !== l) { setSettings((x) => ({ ...x, lang: l })); languageChanged(); } }}>{l === 'hi' ? 'हिन्दी' : 'English'}</Chip>))}</div>
        </Card>

        <Card title={hi ? 'पञ्चाङ्ग (तिथि और एकादशी)' : 'Calendar (tithi and Ekādaśī)'}>
          <p className="text-sm text-[#7A5A6E] mb-2">{hi ? 'तिथि इस स्थान के सूर्योदय से गिनी जाती है। ज़्यादातर दिन दोनों एक जैसे होते हैं; कभी-कभी तिथि या एकादशी एक दिन आगे-पीछे हो सकती है।' : 'The tithi is reckoned from sunrise at this place. Most days both agree; sometimes a tithi or an Ekādaśī falls a day apart.'}</p>
          <div className="flex gap-2">{(['mayapur', 'vrindavan'] as const).map((p) => (
            <Chip key={p} on={(s.calPlace || 'vrindavan') === p} onClick={() => setSettings((x) => ({ ...x, calPlace: p }))}>{p === 'mayapur' ? (hi ? 'श्री मायापुर' : 'Śrī Māyāpur') : (hi ? 'श्री वृन्दावन' : 'Śrī Vṛndāvana')}</Chip>))}</div>
        </Card>

        <Card title={hi ? 'तुम्हारा नाम' : 'Your name'}>
          <label className="flex items-center justify-between gap-3 py-1"><span>{hi ? 'सब तुम्हें इस नाम से पुकारेंगे' : 'Everyone will call you'}</span>
            <input className="w-40 rounded-lg border border-[#F3C6DE] px-2 py-1" maxLength={40} placeholder={hi ? 'रसिका' : 'Rasika'} defaultValue={s.userName || ''}
              onBlur={(e) => { const v = cleanName(e.target.value); e.target.value = v; if (v !== (s.userName || '')) { setSettings((x) => ({ ...x, userName: v })); nameChanged(); } }} /></label>
          <div className="flex gap-2 py-1">{(['f', 'm'] as const).map((g) => (
            <Chip key={g} on={(s.userGender || 'f') === g} onClick={() => { if ((s.userGender || 'f') !== g) { setSettings((x) => ({ ...x, userGender: g })); nameChanged(); } }}>{g === 'f' ? (hi ? 'स्त्री' : 'Woman') : (hi ? 'पुरुष' : 'Man')}</Chip>))}</div>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'खाली छोड़ो तो "रसिका"। नाम हिन्दी या अंग्रेज़ी में लिख सकते हो।' : 'Leave empty for "Rasika". You can type it in Hindi or English letters.'}</p>
        </Card>

        {helper.available() && <RemoteCard hi={hi} />}

        <Card title={hi ? 'पृष्ठभूमि संगीत' : 'Background music'}>
          <label className="flex items-center justify-between py-1"><span>{hi ? 'धीमा संगीत (बाँसुरी, सितार…)' : 'Soft music (bansuri, sitar…)'}</span>
            <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={s.musicOn !== false} onChange={(e) => setSettings((x) => ({ ...x, musicOn: e.target.checked }))} /></label>
          <label className="flex items-center justify-between gap-3 py-1"><span>{hi ? 'आवाज़' : 'Volume'}</span>
            <input type="range" min={0.05} max={1} step={0.05} className="flex-1 accent-[#D9127F]" value={s.musicVol ?? 0.35} onChange={(e) => setSettings((x) => ({ ...x, musicVol: Number(e.target.value) }))} /></label>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'हर समय का अपना संगीत (public/music में रखी फ़ाइलें); जब कोई बोलता है तो अपने-आप धीमा हो जाता है।' : 'Each time of day has its own music (files in public/music); it goes quieter by itself whenever someone speaks.'}</p>
        </Card>

        <Card title={hi ? 'तुम्हारी बात' : 'Your speaking'}>
          <label className="flex items-center justify-between py-1 gap-3"><span>{hi ? 'रुकने पर कितनी देर बाद उत्तर दें' : 'Wait after you pause'}: <b>{((s.waitMs || 1800) / 1000).toFixed(1)} s</b></span>
            <input type="range" min={1000} max={4000} step={250} value={s.waitMs || 1800} onChange={(e) => setSettings((x) => ({ ...x, waitMs: Number(e.target.value) }))} /></label>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'अगर वह तुम्हारी पूरी बात से पहले बोल पड़ें, इसे बढ़ाओ। अगले बार जागने पर लागू होगा।' : 'If she answers before you finish, make it longer. Applies from her next wake.'}</p>
        </Card>

        <Card title={hi ? 'लीला की आवाज़ें' : 'Pastime voices'}>
          <label className="flex items-center justify-between py-1"><span>{hi ? 'हर पात्र की लाइव आवाज़ (तुरन्त)' : "Each person's live voice (instant)"}</span>
            <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={s.liveBook !== false} onChange={(e) => setSettings((x) => ({ ...x, liveBook: e.target.checked }))} /></label>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'बन्द करने पर धीमी पढ़ने वाली आवाज़ें — शब्द हमेशा ठीक किताब जैसे, पर रोज़ की सीमा कम।' : 'Off: the slower read-aloud voices — always word-exact, but a small daily limit.'}</p>
          <label className="flex items-center justify-between gap-3 py-1 mt-1"><span>{hi ? 'श्री राधे और पात्रों की बातचीत भी प्राकृतिक आवाज़ में' : "Śrī Rādhe's and the characters' talks in the natural voice too"}</span>
            <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={s.naturalTalk === true} onChange={(e) => setSettings((x) => ({ ...x, naturalTalk: e.target.checked }))} /></label>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'उत्तर 2–4 सेकंड धीरे आते हैं, और बोलते समय बीच में रोक नहीं सकते। Supabase में "chat" फ़ंक्शन चाहिए। अगली बार जागने पर लागू होगा।' : 'Answers come 2–4 seconds slower, and you cannot interrupt mid-sentence. Needs the "chat" function in Supabase. Applies from the next wake-up.'}</p>
          <label className="flex items-center justify-between gap-3 py-1 mt-1"><span>{hi ? 'बैकअप आवाज़: जब Google की लाइव आवाज़ न मिले, प्राकृतिक आवाज़ में पढ़ते और बात करते रहो' : 'Backup voice: when Google\'s live voice fails, read and talk on in the natural voice'}</span>
            <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={s.backupVoice === true} onChange={(e) => setSettings((x) => ({ ...x, backupVoice: e.target.checked }))} /></label>
          <p className="text-xs text-[#7A5A6E]">{hi ? 'चालू हो तो राधे और सभी पात्र भी बैकअप आवाज़ में बात करते हैं (उत्तर थोड़ा धीरे)। बन्द हो तो पाठ रुक जाएगा और बताया जाएगा।' : 'When on, Śrī Rādhe and every character also talk in the backup voice (answers a little slower). When off, the reading pauses and tells you.'}</p>
        </Card>

        <Card title={hi ? 'वह स्वयं कब बात करें' : 'When she speaks first'}>
          <label className="flex items-center justify-between py-1"><span>{hi ? 'इस डिवाइस पर स्वयं बात करें' : 'Speaks first on this device'}</span>
            <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={s.proactive} onChange={(e) => setSettings((x) => ({ ...x, proactive: e.target.checked }))} /></label>
          {time(hi ? 'सुबह का प्रसाद' : 'Morning prasādam', s.meals.breakfast, (v) => setSettings((x) => ({ ...x, meals: { ...x.meals, breakfast: v } })))}
          {time(hi ? 'दोपहर का प्रसाद' : 'Midday prasādam', s.meals.lunch, (v) => setSettings((x) => ({ ...x, meals: { ...x.meals, lunch: v } })))}
          {time(hi ? 'रात का प्रसाद' : 'Evening prasādam', s.meals.dinner, (v) => setSettings((x) => ({ ...x, meals: { ...x.meals, dinner: v } })))}
          {time(hi ? 'शान्त समय से' : 'Quiet from', s.quiet.from, (v) => setSettings((x) => ({ ...x, quiet: { ...x.quiet, from: v } })))}
          {time(hi ? 'शान्त समय तक' : 'Quiet until', s.quiet.to, (v) => setSettings((x) => ({ ...x, quiet: { ...x.quiet, to: v } })))}
          {num(hi ? 'चुप्पी के इतने घण्टे बाद हाल पूछें' : 'Check on me after hours of silence', s.careHours, 0.5, 12, 0.5, (v) => setSettings((x) => ({ ...x, careHours: v })))}
          {num(hi ? 'अभी की लीला हर इतने मिनट (0 = बन्द)' : 'Pastime now every minutes (0 = off)', s.pastimeEveryMin, 0, 600, 15, (v) => setSettings((x) => ({ ...x, pastimeEveryMin: v })))}
          {num(hi ? 'माइक संवेदनशीलता (कम = अधिक संवेदनशील)' : 'Mic sensitivity (lower = more sensitive)', s.sensitivity, 0.005, 0.2, 0.005, (v) => setSettings((x) => ({ ...x, sensitivity: v })))}
        </Card>

        <Card title={hi ? 'आवाज़ें — हर आवाज़ हिन्दी बोलती है' : 'Voices — every voice speaks Hindi'}>
          {who.map((w) => (
            <div key={w} className="mb-3">
              <p className="font-semibold">{CAST[w]?.[hi ? 'hi' : 'en'] || w} <span className="text-xs text-[#7A5A6E]">({voiceOf(w)})</span></p>
              <div className="flex flex-wrap gap-2 mt-1">
                <span className="self-center text-xs font-semibold text-[#7A5A6E]">{gender(w) === 'm' ? (hi ? 'पुरुष आवाज़ें:' : 'Male voices:') : (hi ? 'स्त्री आवाज़ें:' : 'Female voices:')}</span>
                {(gender(w) === 'm' ? VOICES_M : VOICES_F).slice(0, open === w ? 99 : 5).map(([v, e, h]) => <Chip key={v} on={voiceOf(w) === v} onClick={() => pick(w, v)}>{hi ? h : e}{open === w ? ` · ${v}` : ''}</Chip>)}
                {open === w && other && <span className="basis-full text-xs font-semibold text-[#7A5A6E]">{gender(w) === 'm' ? (hi ? 'स्त्री आवाज़ें:' : 'Female voices:') : (hi ? 'पुरुष आवाज़ें:' : 'Male voices:')}</span>}
                {open === w && other && (gender(w) === 'm' ? VOICES_F : VOICES_M).map(([v, e, h]) => <Chip key={v} on={voiceOf(w) === v} onClick={() => pick(w, v)}>{hi ? h : e} · {v}</Chip>)}
                <Chip onClick={() => test(w)}>▶</Chip>
                <Chip onClick={() => { setOpen(open === w ? '' : w); setOther(false); }}>{open === w ? (hi ? '▲ कम' : '▲ Fewer') : (hi ? '▼ और आवाज़ें' : '▼ More voices')}</Chip>
                {open === w && <Chip on={other} onClick={() => setOther(!other)}>{gender(w) === 'm' ? (hi ? '+ स्त्री आवाज़ें' : '+ Female voices') : (hi ? '+ पुरुष आवाज़ें' : '+ Male voices')}</Chip>}
              </div>
            </div>
          ))}
          <button className="text-[#D9127F] underline" onClick={() => setMore(!more)}>{more ? (hi ? 'कम दिखाओ' : 'Show fewer') : (hi ? 'सबकी आवाज़ें' : 'All voices')}</button>
        </Card>

        <Card title={hi ? 'सम्पर्क करें' : 'Contact us'}>
          <a className="font-bold text-[#D9127F] break-all select-all" href={`mailto:${CONTACT}?subject=${encodeURIComponent('Śrī Rādhe app')}`}>{CONTACT}</a>
          <p className="text-xs text-[#7A5A6E] mt-1">{hi ? 'प्रश्न, सुझाव या त्रुटि बताने के लिए ईमेल करें।' : 'Email us with questions, suggestions or mistakes you find.'}</p>
        </Card>

        <button className="w-full rounded-xl border border-[#D9127F] text-[#D9127F] py-3 mt-2" onClick={() => { sleepNow(); supabase.auth.signOut().catch((e) => console.warn('sign out failed', e?.message)); }}>{hi ? 'साइन आउट' : 'Sign out'}</button>
      </div>
    </div>
  );
}
const CONTACT = 'brajeshwariuniversity@gmail.com';
// same UPI details and QR as the BBDYS and Harināmāmṛta apps
const UPI = { id: '8923508924@axisbank', name: 'SRI RADHE' };
function Donate({ hi }: { hi: boolean }) {
  const [note, setNote] = useState('');
  const link = `upi://pay?pa=${encodeURIComponent(UPI.id)}&pn=${encodeURIComponent(UPI.name)}&cu=INR&tn=${encodeURIComponent('Donation')}`;
  async function copy() {
    try { await navigator.clipboard.writeText(UPI.id); setNote(hi ? 'UPI ID कॉपी हो गई।' : 'UPI ID copied.'); }
    catch (e: any) { console.warn('copy failed', e?.message); setNote(hi ? 'कॉपी नहीं हुई — UPI ID को चुनकर स्वयं कॉपी करें।' : 'Could not copy — select the UPI ID and copy it yourself.'); }
  }
  return (
    <Card title={hi ? 'दान' : 'Donate'}>
      <p className="text-sm text-[#7A5A6E] mb-2">{hi ? 'आपका दान इस ऐप के कार्य में सहायक होता है। दान स्वैच्छिक है।' : 'Your donation supports the work of this app. Donations are voluntary.'}</p>
      <p className="text-xs text-[#7A5A6E]">{hi ? 'UPI आईडी' : 'UPI ID'}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <b className="text-xl select-all">{UPI.id}</b>
        <button className="rounded-full px-3 py-1 border border-[#D9127F] text-[#D9127F] text-sm font-semibold" onClick={copy}>{hi ? 'कॉपी' : 'Copy'}</button>
      </div>
      <p className="text-sm text-[#7A5A6E] mb-2">{hi ? 'नाम' : 'Name'}: {UPI.name}</p>
      {PHONE
        ? <a href={link} className="block text-center rounded-xl bg-[#D9127F] text-white font-semibold py-2 mb-2">{hi ? 'UPI ऐप से भुगतान करें' : 'Pay with a UPI app'}</a>
        : <p className="text-sm mb-2">{hi ? 'अपने फ़ोन के UPI ऐप से नीचे का QR कोड स्कैन करें।' : 'Scan the QR code below with the UPI app on your phone.'}</p>}
      {!!note && <p className="text-sm text-[#D9127F] mb-2">{note}</p>}
      <img src="./img/upi-qr.jpg" alt="UPI QR" className="w-full max-w-xs mx-auto rounded-xl bg-white" />
      <p className="text-xs text-[#7A5A6E] mt-2">{hi ? 'यदि UPI ऐप "bank limit" जैसी त्रुटि दिखाए, तो अपना UPI ऐप स्वयं खोलें और ऊपर दी गई UPI ID पर भुगतान करें।' : 'If the UPI app shows a "bank limit" error, open your UPI app yourself and pay to the UPI ID above.'}</p>
    </Card>
  );
}
function RemoteCard({ hi }: { hi: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { helper.get().then(setOn); }, []);
  return (
    <Card title={hi ? '📡 फ़ोन रिमोट' : '📡 Phone remote'}>
      <label className="flex items-center justify-between gap-3 py-1"><span>{hi ? 'फ़ोन से यह ऐप खोलो और चलाओ (लैपटॉप चालू होने पर)' : 'Open and use this app from your phone (while the laptop is on)'}</span>
        <input type="checkbox" className="w-5 h-5 accent-[#D9127F] shrink-0" checked={on} onChange={(e) => { setOn(e.target.checked); helper.set(e.target.checked); }} /></label>
      <p className="text-xs text-[#7A5A6E]">{hi ? 'चालू होने पर ऐप Windows के साथ चुपचाप शुरू होता है (न आवाज़, न माइक) और फ़ोन के 📡 से खुलता है। खिड़की बन्द करने पर सब रुक जाता है और ऐप छिपकर इन्तज़ार करता है। पूरी तरह बन्द करने के लिए नीचे टास्कबार के श्री राधे चिह्न पर राइट-क्लिक → Quit।' : 'When on, the app starts silently with Windows (no voice, no microphone) and opens from the 📡 on your phone. Closing the window stops everything and the app waits hidden. To quit fully: right-click the Śrī Rādhe icon in the taskbar tray → Quit.'}</p>
    </Card>
  );
}
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl p-4 mb-3"><h3 className="font-bold text-[#B8860B] mb-2">{title}</h3>{children}</section>
);
const Chip = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`rounded-full px-3 py-1 border border-[#D9127F] text-sm font-semibold ${on ? 'bg-[#D9127F] text-white' : 'bg-white text-[#D9127F]'}`}>{children}</button>
);
