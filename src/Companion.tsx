import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ui, subscribe, start, wake, runPastime, stopNow, setMuted, isMuted, sleepNow, talkTo, leaveCharacter, pauseAll, resumeAll, isSuspended, languageChanged, fromPhone, findPerson, onReply, discussStart, discussSay, discussStop } from './live';
import { helper, startRemote, sendReply, sendWhere, type RemoteCmd } from './remote';
import { RemotePanel } from './RemotePanel';
import { TALK_GROUPS } from './castlive';
import { nameOf } from './voices';
import { portrait } from './art';
import { Book } from './Book';
import { isBookKey, bookOf } from './library';
import { fastingNow, mealNow, ateToday } from './care';
import { startScheduler } from './scheduler';
import { startMusic } from './music';
import { voiceKind } from './pastime';
import { outLevel, outCtx, micRunning, restartMic, micStatus, PHONE } from './audio';
import { useSettings, setSettings, getSettings, isElectron, kv, myName } from './store';
import { kalaAt } from './kala';
import { panjika } from './panjika';
import { SettingsPanel } from './SettingsPanel';
import { PastimeStage, RadheStage, BookStage } from './Stage';

const useUi = () => useSyncExternalStore(subscribe, () => ui.state + '|' + ui.talk.length + '|' + (ui.talk[ui.talk.length - 1]?.text.length || 0) + '|' + (ui.line ? ui.line.ch + ':' + ui.line.i : '') + '|' + ui.error + '|' + isMuted() + '|' + ui.char + '|' + ui.paused + '|' + voiceKind);

export function Companion() {
  useUi();
  const s = useSettings();
  const hi = s.lang === 'hi';
  const [started, setStarted] = useState(false);
  const [view, setView] = useState<'goloka' | 'talk'>(kv.get('view', 'goloka'));
  const [panel, setPanel] = useState(false);
  const ring = useRef<HTMLDivElement>(null);
  const k = kalaAt();
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => { const t = setInterval(() => setDay(new Date().toDateString()), 60_000); return () => clearInterval(t); }, []); // the date changes at midnight
  const pj = useMemo(() => panjika(new Date(), hi, s.calPlace), [day, hi, s.calPlace]);
  const dateLine = (dark: boolean) => (
    <div className={`text-center leading-tight ${dark ? 'text-[#FFE7A8] drop-shadow' : 'text-[#3A1630]'}`}>
      <div className="text-sm md:text-base font-semibold">{pj.date}</div>
      <div className={`text-xs md:text-sm ${dark ? '' : 'text-[#B8860B]'}`}>🌙 {pj.tithi} · {pj.month} · {pj.year}</div>
      {pj.fast && <div className="text-xs md:text-sm font-bold">🙏 {pj.festivals[0]} — {hi ? 'आज व्रत' : 'fast today'}</div>}
      {!!pj.parana && <div className="text-xs md:text-sm font-bold italic text-[#FF6B4A]">🍽 {pj.parana}</div>}
      {!!pj.fastNote && <div className="text-xs md:text-sm font-bold italic text-[#FF6B4A]">🙏 {pj.fastNote}</div>}
      {pj.festivals.filter((f, i) => !(pj.fast && i === 0)).map((f) => pj.big.includes(f)
        ? <div key={f} className="text-xs md:text-sm font-bold"><span className="inline-block rounded-full bg-[#0A9BE0] text-white px-2 py-0.5 my-0.5">🔵 {f}</span></div>
        : <div key={f} className="text-xs md:text-sm font-semibold">🌸 {f}</div>)}
      <div className="text-[10px] md:text-xs opacity-80">{hi ? `तिथि: ${pj.place} के सूर्योदय पर` : `Tithi at sunrise in ${pj.place}`}</div>
    </div>
  );
  const show = (v: 'goloka' | 'talk') => { setView(v); kv.set('view', v); };

  const GREET = () => `[EVENT: Rasika has just opened the app and come to you. Greet her at once, lovingly and playfully from Goloka, and ask how she is. ${fastingNow() ? 'She is fasting today: do not ask about food; bless her fast.' : `If you ask about food, ask only about her ${mealNow()}${ateToday(mealNow()) ? ' — no, she already had it, so do not ask' : ''}.`}]`;
  const lastGreet = useRef(0);
  const greet = () => { lastGreet.current = Date.now(); wake(GREET()); };
  const began = useRef(false);
  async function begin() {
    if (began.current) return; // bounds: one start per app run
    began.current = true;
    outCtx();
    startMusic();
    setStarted(true);
    await start(); // a mic error is shown on screen; she still speaks
    startScheduler();
    startRemote((c, a) => remoteRun.current(c, a)); // the laptop also listens to your phone
    onReply((t, by) => sendReply(t, nameOf(by, getSettings().lang === 'hi')));
    if (!document.hidden) greet(); // started hidden with Windows: she greets when the window is first shown
  }
  const [needTap, setNeedTap] = useState(false);
  useEffect(() => {
    if (isElectron) { begin(); return; } // sound is allowed in the Windows app
    // phone browser: start at once if the browser allows sound; otherwise the first touch anywhere starts her
    const ctx = outCtx();
    const t = setTimeout(() => { if (ctx.state === 'running') begin(); else setNeedTap(true); }, 300);
    const first = () => { setNeedTap(false); begin(); };
    window.addEventListener('pointerdown', first, { once: true });
    window.addEventListener('keydown', first, { once: true });
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); };
  }, []);
  const [remote, setRemote] = useState(false);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    // she keeps going while you use other apps; only closing the app or ⏹ stops her
    let lock: any = null;
    const keepAwake = async () => { // phone: keep the screen from locking while the page is open (a locked phone pauses web pages)
      if (isElectron || !('wakeLock' in navigator) || document.hidden) return;
      try { lock = await (navigator as any).wakeLock.request('screen'); } catch (e: any) { console.warn('wake lock refused', e?.message); }
    };
    const on = () => {
      if (!began.current || document.hidden) return;
      keepAwake();
      if (!isSuspended() && Date.now() - lastGreet.current > 30 * 60_000) greet(); // back after a long time: she greets you
    };
    const bye = () => pauseAll(); // the tab or window is closing
    keepAwake();
    document.addEventListener('visibilitychange', on);
    window.addEventListener('pagehide', bye);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('pagehide', bye); try { lock?.release(); } catch { /* released */ } };
  }, []);
  const stopAll = () => { pauseAll(); setStopped(true); };
  const resume = () => { resumeAll(); setStopped(false); greet(); };
  // commands from your phone (phone remote), done here on the laptop
  const remoteRun = useRef<(c: RemoteCmd, a: string) => Promise<void> | void>(() => {});
  remoteRun.current = async (c, a) => {
    if (c === 'music' && a === 'where') return sendWhere(ui.period, ui.line?.ch ?? 0, ui.line?.i ?? 0, ui.state === 'pastime' && !!ui.line); // the phone's book follows the laptop
    // shortcut: these ride on commands the remote_commands table already allows, so no Supabase change is needed
    if (c === 'stopall' && a === 'quit') { stopAll(); setTimeout(() => (helper.available() ? helper.wait() : window.close()), 800); return; } // closes the window but keeps waiting for the phone, so it can be opened again
    if (c === 'pause' && (a === 'mic-off' || a === 'mic-on')) return setMuted(a === 'mic-off');
    if (c === 'stopall') return stopAll();
    if (c === 'resume') { if (isSuspended()) resume(); return; }
    if (c === 'dstop') return discussStop();
    if (c === 'music') return setSettings((x) => ({ ...x, musicOn: a !== 'off' }));
    if (isSuspended()) { resumeAll(); setStopped(false); } // any other command wakes her
    if (c === 'open') return greet();
    if (c === 'say') return fromPhone(a);
    if (c === 'discuss') return discussStart(a);
    if (c === 'dsay') return discussSay(a);
    if (c === 'dstop') return discussStop();
    if (c === 'pastime' && a) { // chosen in the book on the phone: "<period or book:id>|<line index>"
      const [k, i] = a.split('|'); const at = Number(i);
      if (!k || !Number.isInteger(at) || at < 0) { console.warn('remote pastime: bad choice', a); return; }
      setBook(false); return runPastime(k, 'at', at);
    }
    if (c === 'pastime') return runPastime(kalaAt().k, 'now');
    if (c === 'pause') return stopNow();
    if (c === 'back') { // from anywhere — a person, a reading or a discussion — back to Śrī Rādhe
      if (ui.state === 'char') return leaveCharacter('radhe');
      discussStop();
      if (ui.state === 'pastime') { stopNow(); for (let i = 0; i < 50 && ui.state === 'pastime'; i++) await new Promise((r) => setTimeout(r, 100)); } // bounds: 5 s
      setBook(false); show('talk');
      return wake('[EVENT: Rasika asked from her phone to come back to you. Welcome her in one short loving sentence and ask what she would like.]');
    }
    if (c === 'talk') { const who = findPerson(a); if (who) return talkTo(who); return wake(`[Rasika asked from her phone to talk with "${a}", but no such person is found in the books. Tell her lovingly.]`); }
  };
  const [people, setPeople] = useState(false);
  const [book, setBook] = useState(false);
  const setLang = (l: 'en' | 'hi') => { if (s.lang === l) return; setSettings((x) => ({ ...x, lang: l })); if (began.current) languageChanged(); };
  const langBtns = (dark: boolean) => (
    <span className="flex gap-1 mr-3">
      {(['en', 'hi'] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} className={`rounded-full px-3 py-0.5 text-sm font-semibold border ${s.lang === l ? 'bg-[#D9127F] text-white border-[#D9127F]' : dark ? 'bg-black/30 text-[#FFE7A8] border-[#FFE7A8]' : 'bg-white text-[#D9127F] border-[#D9127F]'}`}>{l === 'en' ? 'English' : 'हिन्दी'}</button>
      ))}
    </span>
  );
  useEffect(() => { // talk view: her voice makes the ring glow
    let id = 0;
    const loop = () => {
      const v = Math.min(1, outLevel() * 6), m = Math.min(1, ui.micLevel * 12);
      if (ring.current) ring.current.style.boxShadow = `0 0 ${20 + v * 70}px ${4 + v * 26}px rgba(217,18,127,${0.25 + v * 0.6}), 0 0 0 ${2 + m * 10}px rgba(184,134,11,${0.3 + m * 0.5})`;
      id = requestAnimationFrame(loop);
    };
    loop(); return () => cancelAnimationFrame(id);
  }, [view]);

  const status = {
    off: hi ? 'श्री राधे से मिलने के लिए छुओ' : 'Tap to meet Śrī Rādhe',
    sleep: hi ? 'आराम कर रही हैं — बोलो तो जाग जाएँगी' : 'Resting — speak and she wakes',
    connecting: hi ? 'गोलोक से आ रही हैं…' : 'Coming from Goloka…',
    live: hi ? 'सुन रही हैं — बस बोलो' : 'Listening — just talk',
    pastime: hi ? 'लीला चल रही है — कुछ पूछना हो तो बस बोलो, या ■ दबाओ' : 'Pastime playing — just speak to ask something, or press ■',
    char: hi ? `${nameOf(ui.char, true)} तुमसे बात कर रही/रहे हैं — बस बोलो` : `Talking with ${nameOf(ui.char, false)} — just speak`,
  }[started ? ui.state : 'off'];
  const statusText = stopped ? (hi ? 'सब बन्द है — 🙏 दबाकर फिर शुरू करो' : 'Stopped — press 🙏 to start again') : status;
  const [micTick, setMicTick] = useState(0);
  const [micMsg, setMicMsg] = useState('');
  useEffect(() => { const t = setInterval(() => setMicTick((n) => n + 1), 1500); return () => clearInterval(t); }, []); // keeps the microphone line up to date
  const micOff = micTick >= 0 && started && !stopped && !isMuted() && !micRunning();
  const face = ui.state === 'char' ? portrait(ui.char) || './img/logo.jpg' : './img/radhe.jpg';
  const err = ui.error === 'mic-denied' ? (hi ? 'माइक की अनुमति दो (ब्राउज़र में ताले के निशान से)।' : 'Allow the microphone (lock icon in the address bar).')
    : ui.error === 'live-voice' ? (hi ? 'Google की आवाज़ अभी उपलब्ध नहीं (मुफ़्त सीमा पूरी हो सकती है)। थोड़ी देर बाद ▶ लीला आगे सुनो दबाओ।' : 'Google\'s live voice is not available right now (the free limit may be used up). Press ▶ Continue in a little while.')
    : ui.error === 'backup-voice' ? (hi ? 'Google की लाइव आवाज़ अभी आराम कर रही है — सब बैकअप आवाज़ में बात कर रहे हैं (उत्तर थोड़ा धीरे आते हैं)।' : "Google's live voice is resting — everyone is talking in the backup voice (answers come a little slower).")
    : ui.error.startsWith('connect-failed') && /quota|billing|429|RESOURCE_EXHAUSTED/i.test(ui.error) ? (hi ? 'Google की लाइव आवाज़ की आज की सीमा पूरी हो गई है। सीमा खुलने (या बिलिंग चालू करने) तक किताबें और बातचीत बैकअप आवाज़ में होंगी।' : "Google's live-voice limit is used up for now. Books and talks use the backup voice until the limit resets (or billing is turned on).")
    : ui.error.startsWith('connect-failed') ? (hi ? 'राधे तक पहुँच नहीं हो रही। थोड़ी देर में फिर बोलो।' : 'Cannot reach Rādhe now. Try again shortly.') // Google's own (English) reason stays in the log, not on screen
    : ui.error ? (hi ? 'कुछ रुकावट आई — थोड़ी देर में फिर बोलो।' : 'Something got in the way — try again shortly.') : '';
  useEffect(() => { if (ui.error) console.warn('shown as a short note; full reason:', ui.error); }, [ui.error]);
  const lastHer = [...ui.talk].reverse().find((m) => m.who === 'her')?.text || '';

  const tapCover = needTap && !started && (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/60 text-white text-center p-6">
      <img src="./img/logo.jpg" className="w-32 h-32 rounded-full border-4 border-[#B8860B] mb-4" />
      <div className="text-2xl font-bold">{hi ? `राधे राधे, ${myName(true)}!` : `Rādhe Rādhe, ${myName(false)}!`}</div>
      <div className="mt-2 text-lg">{hi ? 'कहीं भी छुओ — श्री राधे बोलेंगी' : 'Touch anywhere — Śrī Rādhe will speak'}</div>
    </div>
  );
  const buttons = (
    <>
      {!started && <Btn on onClick={begin}>{hi ? '🙏 श्री राधे से मिलो' : '🙏 Meet Śrī Rādhe'}</Btn>}
      {started && stopped && <Btn on onClick={resume}>🙏 {hi ? 'फिर से शुरू करो' : 'Start again'}</Btn>}
      {started && !stopped && <Btn onClick={stopAll}>⏹ {hi ? 'सब बन्द करो' : 'Stop all'}</Btn>}
      {started && ui.state === 'pastime' && <Btn on onClick={stopNow}>■ {hi ? 'रोको' : 'Pause'}</Btn>}
      {started && ui.state === 'char' && <Btn on onClick={() => leaveCharacter('radhe')}>↩ {hi ? 'राधे के पास' : 'Back to Rādhe'}</Btn>}
      {started && ui.state !== 'pastime' && ui.paused && <Btn on onClick={() => (ui.state === 'char' ? leaveCharacter('continue_reading') : runPastime(ui.period, 'continue'))}>▶ {isBookKey(ui.period) ? (hi ? 'पाठ आगे सुनो' : 'Continue reading') : (hi ? 'लीला आगे सुनो' : 'Continue pastime')}</Btn>}
      {started && ui.state !== 'pastime' && ui.state !== 'char' && <Btn onClick={() => runPastime(k.k, 'now')}>{hi ? 'अभी की लीला' : 'Pastime now'}</Btn>}
      {started && <Btn onClick={() => setBook(true)}>📖 {hi ? 'किताब से चुनो' : 'Choose from book'}</Btn>}
      {started && ui.state !== 'pastime' && <Btn onClick={() => setPeople(!people)}>👥 {hi ? 'किससे बात करें' : 'Talk to…'}</Btn>}
      {started && <Btn onClick={() => setMuted(!isMuted())}>{isMuted() ? (hi ? '🎙 माइक चालू' : '🎙 Unmute') : (hi ? '🔇 माइक बन्द' : '🔇 Mute')}</Btn>}
      {started && people && <div className="basis-full flex flex-col gap-2 items-center">{TALK_GROUPS.map((g) => (
        <div key={g.en} className="w-full max-w-2xl">
          <p className="text-center text-sm font-bold text-[#B8860B] mb-1">{hi ? g.hi : g.en}</p>
          <div className="flex flex-wrap gap-2 justify-center">{g.who.map((w) => <Btn key={w} on={ui.char === w} onClick={() => { setPeople(false); talkTo(w); }}>{nameOf(w, hi)}</Btn>)}</div>
        </div>))}</div>}
      {started && ui.state === 'live' && <Btn onClick={sleepNow}>{hi ? 'आराम करने दो' : 'Let her rest'}</Btn>}
      {view !== 'goloka' && <Btn onClick={() => show('goloka')}>{hi ? 'गोलोक दृश्य' : 'Goloka view'}</Btn>}
    </>
  );

  const lineText = ui.line ? ((ui.line.line.k === 'verse' && ui.line.line.d) || (hi && ui.line.line.h) || ui.line.line.t) : '';
  const caption = ui.state === 'pastime' && ui.line
    ? (isBookKey(ui.period) ? `${hi ? bookOf(ui.period)?.title_hi : bookOf(ui.period)?.title} · ${ui.line.ch} — ${lineText}` : lineText)
    : ui.state === 'live' || ui.state === 'char' ? lastHer : '';
  const verseNow = ui.state === 'pastime' && ui.line?.line.k === 'verse';
  if (view === 'goloka') return (
    <div className="relative h-full w-full bg-black text-white select-none">
      {tapCover}
      {ui.state === 'pastime' && ui.line
        ? (isBookKey(ui.period)
          ? <BookStage book={bookOf(ui.period)?.id || ''} ch={ui.line?.ch || 1} period={k.k} />
          : <PastimeStage item={ui.line} period={ui.period} hi={hi} />)
        : ui.state === 'char'
          ? <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(./img/k_${k.k}.jpg)` }}>
              <div className="absolute inset-0 bg-black/30" />
              <img src={face} className="absolute left-3 top-12 md:left-5 md:top-14 w-20 h-20 md:w-28 md:h-28 rounded-full object-cover border-4 border-[#FFE7A8] shadow-xl" style={{ animation: 'breathe 4s ease-in-out infinite' }} />
            </div>
          : <RadheStage period={k.k} words="" awake={ui.state === 'live'} />}
      {ui.state !== 'pastime' && ui.state !== 'char' && <div className="absolute top-14 right-3 left-36 md:left-48 z-10 flex justify-end"><div className="rounded-2xl bg-black/30 px-3 py-1">{dateLine(true)}</div></div>}
      <header className="absolute top-0 inset-x-0 flex items-center justify-between px-4 pt-3 z-10">
        <span className="text-[#FFE7A8] font-semibold drop-shadow">{hi ? k.hi : k.en}</span>
        <span className="flex items-center">{langBtns(true)}{!isElectron && <button className="text-[#FFE7A8] text-xl drop-shadow mr-2" onClick={() => setRemote(true)} aria-label="Laptop remote">📡</button>}<button className="text-[#FFE7A8] text-2xl drop-shadow" onClick={() => setPanel(true)} aria-label="Settings">⚙</button></span>
      </header>
      <footer className="absolute bottom-0 inset-x-0 flex flex-col items-center gap-2 px-3 pb-4 z-10">
        {ui.state !== 'pastime' && (
          <div className="text-center" onClick={() => (started ? wake() : begin())}>
            <p className="text-3xl font-bold text-[#FFD1E8] drop-shadow">{ui.state === 'char' ? nameOf(ui.char, hi) : (hi ? 'श्री राधे' : 'Śrī Rādhe')}</p>
            <p className="text-[#FFF3DA] drop-shadow">{statusText}</p>{micOff && <button onClick={async (e) => { e.stopPropagation(); const r = await restartMic(); setMicMsg(r || ''); }} className="mt-2 rounded-full px-4 py-2 bg-[#D9127F] text-white font-semibold">🎙 {hi ? 'माइक चालू करो' : 'Turn microphone on'}</button>}{(micOff || !!micMsg) && PHONE && <p className="text-[11px] opacity-70">{micStatus()} {micMsg}</p>}
            {!!err && <p className="text-[#FFB3D6] text-sm mt-1">{err}</p>}
          </div>
        )}
        {/* her words (or the book line) sit above the buttons, never behind them */}
        {!!caption && <div className={`w-full md:w-[72%] rounded-2xl bg-black/55 px-5 py-3 text-base md:text-lg leading-relaxed max-h-[24vh] md:max-h-[38vh] overflow-y-auto ${verseNow ? 'text-center text-[#FFE7A8]' : 'text-white'}`}>{caption}</div>}
        <div className="flex flex-wrap gap-2 justify-center">{ui.state === 'pastime' ? <><Btn on onClick={stopNow}>■ {hi ? 'रोको' : 'Pause'}</Btn><Btn onClick={() => setBook(true)}>📖 {hi ? 'किताब' : 'Book'}</Btn><Btn onClick={stopAll}>⏹ {hi ? 'सब बन्द करो' : 'Stop all'}</Btn></> : buttons}</div>
        <p className="text-center text-[11px] leading-tight text-[#FFF3DA]/80 drop-shadow">{hi ? 'रचयिता' : 'Designed by'}: <b>Bhakti Rasika Janārdan Swami</b> (Founder - BGIU), Radhakund</p>
      </footer>
      {panel && <SettingsPanel onClose={() => setPanel(false)} />}
      {remote && <RemotePanel onOpen={stopAll} onClose={() => setRemote(false)} />}
      {book && <Book hi={hi} onClose={() => setBook(false)} />}
    </div>
  );

  return (
    <div className="min-h-full flex flex-col bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgba(255,238,247,.78),rgba(255,238,247,.92)), url(./img/k_${k.k}.jpg)` }}>
      {tapCover}
      <header className="flex items-center justify-between px-4 pt-3">
        <span className="text-[#B8860B] font-semibold">{hi ? k.hi : k.en}</span>
        <span className="flex items-center">{langBtns(false)}{!isElectron && <button className="text-[#D9127F] text-xl mr-2" onClick={() => setRemote(true)} aria-label="Laptop remote">📡</button>}<button className="text-[#D9127F] text-2xl" onClick={() => setPanel(true)} aria-label="Settings">⚙</button></span>
      </header>
      <div className="px-4 pt-2">{dateLine(false)}</div>
      <main className="flex-1 flex flex-col items-center px-4">
        {/* a small portrait at the side, so the picture of Rādhā and Kṛṣṇa behind stays uncovered */}
        <div className="w-full max-w-xl mt-3 flex items-center gap-3 self-center">
          <div ref={ring} onClick={() => (started ? wake() : begin())} className="shrink-0 w-20 h-20 md:w-24 md:h-24 rounded-full overflow-hidden border-4 border-[#B8860B] cursor-pointer">
            <img src={face} alt={ui.state === 'char' ? nameOf(ui.char, hi) : (hi ? 'श्री राधे' : 'Śrī Rādhe')} className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#D9127F] leading-tight">{ui.state === 'char' ? nameOf(ui.char, hi) : (hi ? 'श्री राधे' : 'Śrī Rādhe')}</h1>
            <p className="text-[#7A5A6E] text-sm">{statusText}</p>
            {micOff && <button onClick={async (e) => { e.stopPropagation(); const r = await restartMic(); setMicMsg(r || ''); }} className="mt-1 rounded-full px-3 py-1 bg-[#D9127F] text-white text-sm font-semibold">🎙 {hi ? 'माइक चालू करो' : 'Turn microphone on'}</button>}
            {(micOff || !!micMsg) && PHONE && <p className="text-[11px] opacity-70">{micStatus()} {micMsg}</p>}
          </div>
        </div>
        {!!err && <p className="text-[#D9127F] text-sm mt-2 text-center">{err}</p>}
        <div className="w-full max-w-xl mt-4 flex-1 overflow-y-auto space-y-2 pb-4">
          {ui.talk.slice(-14).map((m, i) => (
            <div key={i} className={`rounded-2xl px-4 py-2 max-w-[85%] ${m.who === 'her' ? 'bg-white text-[#3A1630]' : 'bg-[#FCE1EF] text-[#3A1630] ml-auto'}`}>{m.who === 'her' && m.by && m.by !== 'radhe' && <b className="text-[#D9127F]">{nameOf(m.by, hi)}: </b>}{m.text}</div>
          ))}
        </div>
      </main>
      <footer className="flex flex-wrap gap-2 justify-center px-4 pb-5 pt-2">{buttons}</footer>
      {panel && <SettingsPanel onClose={() => setPanel(false)} />}
      {remote && <RemotePanel onOpen={stopAll} onClose={() => setRemote(false)} />}
      {book && <Book hi={hi} onClose={() => setBook(false)} />}
    </div>
  );
}

const Btn = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`rounded-full px-4 py-2 font-semibold border border-[#D9127F] backdrop-blur ${on ? 'bg-[#D9127F] text-white' : 'bg-white/85 text-[#D9127F]'}`}>{children}</button>
);
