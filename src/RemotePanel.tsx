// Phone remote for the laptop: open the app there, speak or type to Śrī Rādhe, start or stop a pastime, call someone.
// Everything is heard through the laptop speakers; this phone stays silent while the remote is open.
import { Book } from './Book';
import { askWhere } from './remote';
import React, { useEffect, useRef, useState } from 'react';
import { useSettings } from './store';
import { sendRemote, watchChat, startPhoneMic, type RemoteCmd, type ChatRow } from './remote';
import { TALK_GROUPS } from './castlive';
import { nameOf } from './voices';
import { BOOKS } from './library';
import { kalaAt } from './kala';
import { startDiscussion, stopDiscussion, EXCHANGES } from './rasika';

export function RemotePanel({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const hi = useSettings().lang === 'hi';
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [listening, setListening] = useState(false);
  const [who, setWho] = useState(false);
  const [dBook, setDBook] = useState('Govinda-līlāmṛta');
  const [dTopic, setDTopic] = useState('');
  const [dState, setDState] = useState<{ state: string; turn: number; note?: string }>({ state: 'off', turn: 0 });
  useEffect(() => () => stopDiscussion(true), []);
  function startTalk() {
    const k = kalaAt();
    const topic = dTopic.trim() || (dBook === 'Govinda-līlāmṛta' ? (hi ? `अभी की लीला — ${k.hi}` : `the pastime of the time now — ${k.en}`) : '');
    startDiscussion(topic, dBook, (st) => setDState(st));
  }
  const [pick, setPick] = useState(false);
  const [where, setWhere] = useState<{ key: string; ch: number; i: number } | null>(null); // the line the laptop is reading
  const [whereTick, setWhereTick] = useState(0); // the book is shown again when the laptop's place is known
  useEffect(() => { // while the book is open here, follow the laptop's reading place every 8 s
    if (!pick) return;
    let alive = true;
    const look = async () => { const w = await askWhere(); if (alive && w && (w.key !== where?.key || w.ch !== where?.ch || w.i !== where?.i)) { setWhere(w); setWhereTick((t) => t + 1); } };
    look(); const t = setInterval(look, 8000);
    return () => { alive = false; clearInterval(t); };
  }, [pick]); // the book chooser; what you tap plays on the laptop
  const [micOff, setMicOff] = useState(false); // the laptop's mic, as this phone last set it
  const rec = useRef<any>(null);
  const [chat, setChat] = useState<ChatRow[]>([]);
  const [liveOn, setLiveOn] = useState(false);
  const [lvl, setLvl] = useState(0);
  const stopLive = useRef<(() => void) | null>(null);
  useEffect(() => () => { stopLive.current?.(); }, []);
  async function toggleLive() {
    if (liveOn) { stopLive.current?.(); stopLive.current = null; setLiveOn(false); setNote(''); return; }
    setNote(hi ? 'जोड़ रहे हैं…' : 'Connecting…');
    sendRemote('open').catch(() => {}); // the laptop app opens (or wakes) and listens
    const r = await startPhoneMic((l) => setLvl(l));
    if (typeof r === 'string') { setNote((hi ? 'माइक नहीं चला: ' : 'Microphone failed: ') + r); return; }
    stopLive.current = r; setLiveOn(true);
    setNote(hi ? 'अब बोलो — लैपटॉप वाली श्री राधे सीधे सुन रही हैं और लैपटॉप से जवाब देंगी।' : 'Speak now — Śrī Rādhe on the laptop hears you directly and answers from the laptop.');
  }
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => watchChat(setChat), []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [chat]);
  useEffect(() => { onOpen(); return () => { try { rec.current?.abort(); } catch { /* stopped */ } }; }, []); // this phone's own Śrī Rādhe is quiet while you use the remote

  async function go(cmd: RemoteCmd, arg = '', label = '') {
    if (busy) return;
    setBusy(true); setNote(hi ? 'भेज रहे हैं…' : 'Sending…');
    const r = await sendRemote(cmd, arg);
    setBusy(false);
    setNote(r === 'done' ? `✓ ${label || (hi ? 'लैपटॉप ने सुना' : 'The laptop got it')}`
      : r === 'sent' ? (cmd === 'open'
        ? (hi ? 'लैपटॉप ने जवाब नहीं दिया। फ़ोन बन्द पड़े ऐप को नहीं खोल सकता — लैपटॉप चालू और जागा हुआ हो, और ऐप पीछे चल रहा हो। एक बार लैपटॉप पर ऐप खोलकर ⚙ सेटिंग में "फ़ोन रिमोट" चालू करो; फिर वह Windows के साथ अपने-आप पीछे चलेगा और यहाँ से खुलेगा।' : 'The laptop did not answer. The phone cannot open an app that is fully closed — the laptop must be on and awake, with the app running in the background. Open the app on the laptop once and switch on "Phone remote" in ⚙ Settings; it then runs quietly with Windows and opens from here.')
        : (hi ? 'भेज दिया, पर लैपटॉप ने अभी जवाब नहीं दिया — क्या लैपटॉप चालू है और "फ़ोन रिमोट" सेटिंग चालू है?' : 'Sent, but the laptop has not answered — is the laptop on, with the "Phone remote" setting switched on?'))
      : (hi ? 'नहीं भेज सके: ' : 'Could not send: ') + r + (/remote_commands/.test(r) ? (hi ? ' (Supabase में remote.sql चलाना है)' : ' (run remote.sql in Supabase)') : ''));
  }
  function say() { const t = text.trim(); if (!t) return; setText(''); go('say', t, hi ? `कहा: "${t.slice(0, 40)}"` : `Said: "${t.slice(0, 40)}"`); }
  function dictate() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setNote(hi ? 'इस ब्राउज़र में बोलकर लिखना नहीं है — लिखकर भेजो (या कीबोर्ड का 🎙 दबाओ)।' : 'Speaking is not available in this browser — type instead (or use the keyboard 🎙).'); return; }
    try {
      const r = new SR(); rec.current = r;
      r.lang = hi ? 'hi-IN' : 'en-IN'; r.interimResults = true; r.maxAlternatives = 1;
      let final = '';
      r.onresult = (e: any) => { let t = ''; for (const x of e.results) t += x[0].transcript; final = t; setText(t); };
      r.onerror = (e: any) => { console.warn('dictation error', e?.error); setListening(false); if (e?.error === 'not-allowed') setNote(hi ? 'माइक की अनुमति दो।' : 'Allow the microphone.'); };
      r.onend = () => { setListening(false); if (final.trim()) { setText(''); go('say', final.trim(), hi ? `कहा: "${final.trim().slice(0, 40)}"` : `Said: "${final.trim().slice(0, 40)}"`); } };
      setListening(true); setNote(hi ? 'बोलो… (रुकते ही भेज देंगे)' : 'Speak… (sent when you pause)');
      r.start();
    } catch (e: any) { console.warn('dictation failed', e?.message); setListening(false); }
  }
  const B = ({ c, a = '', children, main }: { c: RemoteCmd; a?: string; children: React.ReactNode; main?: boolean }) => (
    <button disabled={busy} onClick={() => go(c, a)} className={`rounded-full px-4 py-2 font-semibold border border-[#D9127F] disabled:opacity-50 ${main ? 'bg-[#D9127F] text-white' : 'bg-white text-[#D9127F]'}`}>{children}</button>
  );
  return (
    <div className="fixed inset-0 z-50 bg-[#FFEEF7] overflow-y-auto">
      <div className="max-w-md mx-auto p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-2xl font-bold text-[#D9127F]">📡 {hi ? 'लैपटॉप रिमोट' : 'Laptop remote'}</h2>
          <button className="text-[#D9127F] text-2xl" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="text-sm text-[#7A5A6E] mb-3">{hi ? 'यहाँ से जो कहोगे, लैपटॉप वाली श्री राधे उसे करेंगी और लैपटॉप के स्पीकर से बोलेंगी।' : 'What you send here, Śrī Rādhe on the laptop does — speaking through the laptop speakers.'}</p>
        <div className="flex flex-wrap gap-2 mb-4">
          <B c="open" main>💻 {hi ? 'लैपटॉप पर ऐप खोलो' : 'Open the app on the laptop'}</B>
          <B c="stopall" a="quit">✖ {hi ? 'लैपटॉप पर ऐप बन्द करो' : 'Close the app on the laptop'}</B>
          <button disabled={busy} onClick={() => { const off = !micOff; setMicOff(off); go('pause', off ? 'mic-off' : 'mic-on', off ? (hi ? 'लैपटॉप का माइक बन्द' : 'Laptop mic off') : (hi ? 'लैपटॉप का माइक चालू' : 'Laptop mic on')); }} className={`rounded-full px-4 py-2 font-semibold border border-[#D9127F] disabled:opacity-50 ${micOff ? 'bg-[#D9127F] text-white' : 'bg-white text-[#D9127F]'}`}>{micOff ? (hi ? '🎙 माइक चालू करो' : '🎙 Mic on') : (hi ? '🔇 माइक बन्द करो' : '🔇 Mic off')}</button>
        </div>
        <div className="bg-white rounded-2xl p-3 mb-4 text-center">
          <button onClick={toggleLive} className={`w-full rounded-2xl py-4 text-xl font-bold border-2 border-[#D9127F] ${liveOn ? 'bg-[#D9127F] text-white' : 'bg-white text-[#D9127F]'}`}>
            {liveOn ? (hi ? '🔴 लाइव बात चल रही है — बन्द करो' : '🔴 Talking live — tap to stop') : (hi ? '🎙 फ़ोन से सीधे बात करो (लाइव)' : '🎙 Talk live through the phone')}</button>
          {liveOn && <div className="h-2 rounded-full bg-[#FCE4F1] mt-2 overflow-hidden"><div className="h-full bg-[#D9127F] transition-all" style={{ width: `${Math.min(100, lvl * 1500)}%` }} /></div>}
          <p className="text-xs text-[#7A5A6E] mt-2">{hi ? 'फ़ोन माइक की तरह काम करेगा: तुम जो बोलोगे, लैपटॉप वाली श्री राधे (या जिससे तुम बात कर रहे हो) उसी समय सुनेंगी और लैपटॉप से बोलेंगी।' : 'The phone works as a microphone: what you say, Śrī Rādhe on the laptop (or whoever you are talking with) hears at once and answers from the laptop.'}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 mb-4">
          <p className="font-semibold text-[#3A1630] mb-2">{hi ? 'श्री राधे से कहो या पूछो' : 'Say or ask Śrī Rādhe'}</p>
          {chat.length > 0 && <div className="max-h-72 overflow-y-auto mb-2 space-y-2">
            {chat.map((r) => <div key={r.id} className={`rounded-2xl px-3 py-2 text-sm ${r.cmd === 'say' ? 'ml-8 bg-[#D9127F] text-white' : r.cmd === 'dsay' ? 'ml-8 bg-[#FCE4F1] text-[#3A1630]' : 'mr-8 bg-[#FFEEF7] text-[#3A1630]'}`}>{r.cmd === 'dsay' ? (hi ? 'रसिका: ' : 'Rasika: ') : ''}{r.arg}</div>)}
            <div ref={end} />
          </div>}
          <textarea className="w-full rounded-xl border border-[#F3C6DE] px-3 py-2 mb-2" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={hi ? 'जैसे: आज की लीला सुनाओ' : 'e.g. Tell me today’s pastime'} />
          <div className="flex gap-2">
            <button disabled={busy || listening} onClick={dictate} className="flex-1 rounded-xl border border-[#D9127F] text-[#D9127F] py-2 font-semibold disabled:opacity-50">{listening ? (hi ? '🎙 सुन रहे हैं…' : '🎙 Listening…') : (hi ? '🎙 बोलकर भेजो' : '🎙 Speak')}</button>
            <button disabled={busy || !text.trim()} onClick={say} className="flex-1 rounded-xl bg-[#D9127F] text-white py-2 font-semibold disabled:opacity-50">{hi ? 'भेजो ➤' : 'Send ➤'}</button>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3 mb-4">
          <p className="font-semibold text-[#3A1630] mb-1">🗣 {hi ? 'रसिका फ़ोन — श्री राधे से चर्चा' : 'Rasika phone — discussion with Śrī Rādhe'}</p>
          <p className="text-xs text-[#7A5A6E] mb-2">{hi ? `यह फ़ोन रसिका मञ्जरी बनकर लैपटॉप वाली श्री राधे से किताबों पर चर्चा करेगा — लगभग ${EXCHANGES} बार पूछना-बताना, फिर अपने-आप रुकेगा। तुम सुनो, और लैपटॉप पर कभी भी बीच में बोल सकते हो।` : `This phone becomes Rasika Mañjarī and discusses the books with Śrī Rādhe on the laptop — about ${EXCHANGES} exchanges, then it stops by itself. Just listen; you can join in at the laptop anytime.`}</p>
          <select className="w-full rounded-xl border border-[#F3C6DE] px-3 py-2 mb-2 bg-white" value={dBook} onChange={(e) => setDBook(e.target.value)} disabled={dState.state !== 'off' && dState.state !== 'done'}>
            {['Govinda-līlāmṛta', ...BOOKS.map((b) => b.title)].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input className="w-full rounded-xl border border-[#F3C6DE] px-3 py-2 mb-2" maxLength={120} value={dTopic} onChange={(e) => setDTopic(e.target.value)} placeholder={hi ? 'विषय (खाली छोड़ो तो अभी के समय की लीला)' : 'Topic (empty = the pastime of the time now)'} disabled={dState.state !== 'off' && dState.state !== 'done'} />
          {dState.state === 'off' || dState.state === 'done'
            ? <button onClick={startTalk} className="w-full rounded-xl bg-[#D9127F] text-white py-2 font-semibold">▶ {hi ? 'चर्चा शुरू करो' : 'Start the discussion'}</button>
            : <button onClick={() => stopDiscussion(true)} className="w-full rounded-xl border border-[#D9127F] text-[#D9127F] py-2 font-semibold">■ {hi ? 'चर्चा रोको' : 'Stop the discussion'}</button>}
          <p className="text-sm text-[#D9127F] text-center mt-2">{
            dState.state === 'connecting' ? (hi ? 'रसिका तैयार हो रही है…' : 'Rasika is getting ready…')
            : dState.state === 'waiting' ? (hi ? `श्री राधे बोल रही हैं… (${dState.turn}/${EXCHANGES})` : `Śrī Rādhe is speaking… (${dState.turn}/${EXCHANGES})`)
            : dState.state === 'talking' ? (hi ? `रसिका बोल रही है… (${dState.turn}/${EXCHANGES})` : `Rasika is speaking… (${dState.turn}/${EXCHANGES})`)
            : dState.state === 'done' ? (hi ? 'चर्चा पूरी हुई 🙏' : 'The discussion is complete 🙏')
            : dState.note ? (hi ? 'चर्चा रुक गई: ' : 'The discussion stopped: ') + dState.note : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          <B c="pastime">▶ {hi ? 'अभी की लीला' : 'Pastime now'}</B>
          <button disabled={busy} onClick={() => { setWhere(null); setPick(true); }} className="rounded-full px-4 py-2 font-semibold border border-[#D9127F] bg-white text-[#D9127F] disabled:opacity-50">📖 {hi ? 'किताब से चुनो' : 'Choose from a book'}</button>
          <B c="pause">■ {hi ? 'रोको' : 'Pause'}</B>
          <B c="back">↩ {hi ? 'राधे के पास' : 'Back to Rādhe'}</B>
          <B c="stopall">⏹ {hi ? 'सब बन्द करो' : 'Stop all'}</B>
          <B c="resume">🙏 {hi ? 'फिर से शुरू करो' : 'Start again'}</B>
          <B c="music" a="on">🎵 {hi ? 'संगीत चालू' : 'Music on'}</B>
          <B c="music" a="off">🔇 {hi ? 'संगीत बन्द' : 'Music off'}</B>
          <button disabled={busy} onClick={() => setWho(!who)} className="rounded-full px-4 py-2 font-semibold border border-[#D9127F] bg-white text-[#D9127F]">👥 {hi ? 'किससे बात करें' : 'Talk with…'}</button>
        </div>
        {who && <div className="bg-white rounded-2xl p-3 mb-4">{TALK_GROUPS.map((g) => (
          <div key={g.en} className="mb-2"><p className="text-xs font-semibold text-[#7A5A6E] mb-1">{hi ? g.hi : g.en}</p>
            <div className="flex flex-wrap gap-2">{g.who.map((w) => <button key={w} disabled={busy} onClick={() => go('talk', w, nameOf(w, hi))} className="rounded-full px-3 py-1 text-sm border border-[#F3C6DE] text-[#D9127F]">{nameOf(w, hi)}</button>)}</div>
          </div>))}</div>}
        {!!note && <p className="text-sm text-[#D9127F] text-center">{note}</p>}
        {pick && <Book key={`${where?.key}-${where?.ch}-${whereTick}`} at={where} hi={hi} onClose={() => setPick(false)} onPick={(k, i) => { setPick(false); go('pastime', `${k}|${i}`, hi ? 'लैपटॉप पर किताब चल रही है' : 'The book is playing on the laptop'); }} />}
        <p className="text-xs text-[#7A5A6E] mt-4">{hi ? 'लैपटॉप पर: सेटिंग में "फ़ोन रिमोट" चालू हो, और दोनों पर एक ही खाते से प्रवेश हो।' : 'On the laptop: the "Phone remote" setting must be on, and both must be signed in with the same account.'}</p>
      </div>
    </div>
  );
}
