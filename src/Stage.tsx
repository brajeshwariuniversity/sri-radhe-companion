// Plays your Google Flow clips (public/video/...) if present, looping and silent under the voices; otherwise null
export function ClipLoop({ names, fallback }: { names: string[]; fallback: React.ReactNode }) {
  const [i, setI] = useState(0);
  const [ok, setOk] = useState<string[]>([]);
  const [failed, setFailed] = useState(0);
  const key = names.join('|');
  useEffect(() => { setI(0); setOk([]); setFailed(0); }, [key]);
  const src = i < names.length ? names[i] : ok.length ? ok[(i - names.length) % ok.length] : null;
  if (!src || failed >= names.length) return <>{fallback}</>;
  return (
    <video key={src + i} src={src} autoPlay muted playsInline preload="auto" className="absolute inset-0 w-full h-full object-cover"
      onLoadedData={() => setOk((o) => (o.includes(src) ? o : [...o, src]))}
      onEnded={() => setI((x) => x + 1)} // next clip of this scene (they take turns)
      onError={() => { setFailed((f) => f + 1); setI((x) => x + 1); }} />
  );
}

// "Video" view of Goloka: slowly moving scene, floating petals and fireflies, the speaking person glowing with their voice,
// and the book's words as subtitles. Also used for Śrī Rādhe speaking to you from Goloka.
import React, { useEffect, useRef, useState } from 'react';
import { outLevel } from './audio';
import { portrait, sceneArt, RADHE_FACES, faceFor, sceneKey } from './art';
import { nameOf } from './voices';
import { voiceKind, type Item } from './pastime';
import { liveModel } from './livecore';
import { isBookKey, bookOf } from './library';

function Petals() { // drifting lotus petals and golden fireflies, drawn on a canvas
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d');
    if (!g) { console.warn('canvas unavailable'); return; }
    let id = 0, w = 0, h = 0;
    const fit = () => { w = c.width = c.clientWidth; h = c.height = c.clientHeight; };
    fit(); window.addEventListener('resize', fit);
    const P = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 4 + Math.random() * 7, v: 0.0004 + Math.random() * 0.0008, a: Math.random() * 6, f: i % 3 === 0 }));
    const draw = () => {
      g.clearRect(0, 0, w, h);
      for (const p of P) {
        p.y += p.v; p.a += 0.02; p.x += Math.sin(p.a) * 0.0006;
        if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        const x = p.x * w, y = p.y * h;
        if (p.f) { g.fillStyle = `rgba(255,214,102,${0.35 + 0.35 * Math.sin(p.a * 3)})`; g.beginPath(); g.arc(x, y, p.s / 3, 0, 7); g.fill(); }
        else { g.save(); g.translate(x, y); g.rotate(p.a); g.fillStyle = 'rgba(244,143,177,.75)'; g.beginPath(); g.ellipse(0, 0, p.s, p.s / 2, 0, 0, 7); g.fill(); g.restore(); }
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', fit); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

function useGlow(el: React.RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    let id = 0;
    const loop = () => {
      const v = active ? Math.min(1, outLevel() * 6) : 0;
      if (el.current) { el.current.style.boxShadow = `0 0 ${18 + v * 80}px ${3 + v * 28}px rgba(255,190,90,${0.35 + v * 0.55})`; el.current.style.transform = `scale(${1 + v * 0.035})`; }
      id = requestAnimationFrame(loop);
    };
    loop(); return () => cancelAnimationFrame(id);
  }, [active]);
}

const Medallion = ({ who, hi, big }: { who: string; hi: boolean; big?: boolean }) => {
  const src = portrait(who);
  const sz = big ? 'w-44 h-44 md:w-56 md:h-56' : 'w-14 h-14';
  return src
    ? <img src={src} alt="" className={`${sz} rounded-full object-cover border-4 border-[#E8C26A]`} />
    : <div className={`${sz} rounded-full border-4 border-[#E8C26A] bg-gradient-to-br from-[#FCE1EF] to-[#F6C1DD] flex items-center justify-center text-[#D9127F] font-bold ${big ? 'text-6xl' : 'text-xl'}`}>{nameOf(who, true).replace(/^श्री\s*/, '').slice(0, 1)}</div>;
};

const Scene = ({ src }: { src: string }) => (
  <div key={src} className="absolute inset-0 bg-cover bg-center animate-[kenburns_40s_ease-in-out_infinite_alternate]" style={{ backgroundImage: `url(${src})` }} />
);

// the book playing: the camera moves to whoever speaks in the chapter's picture; a soft light glows on them with their voice
function Camera({ src, face, onFace }: { src: string; face: [number, number] | null; onFace: boolean }) {
  const glow = useRef<HTMLDivElement>(null);
  const s = face ? 2.1 : 1.08;
  const lim = (1 - 1 / s) / 2;
  const tx = face ? Math.max(-lim, Math.min(lim, 0.5 - face[0])) : 0;
  const ty = face ? Math.max(-lim, Math.min(lim, 0.5 - face[1])) : 0;
  useEffect(() => {
    let id = 0;
    const loop = () => {
      const v = onFace ? Math.min(1, outLevel() * 7) : 0;
      if (glow.current) glow.current.style.opacity = String(0.15 + v * 0.75);
      id = requestAnimationFrame(loop);
    };
    loop(); return () => cancelAnimationFrame(id);
  }, [onFace]);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-[2600ms] ease-in-out will-change-transform"
        style={{ transform: `scale(${s}) translate(${tx * 100}%, ${ty * 100}%)` }} />
      {onFace && <div ref={glow} className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(255,220,150,.45) 0, rgba(255,220,150,0) 22%)' }} />}
      {!face && <div className="absolute inset-0 animate-[kenburns_40s_ease-in-out_infinite_alternate]" />}
    </div>
  );
}

// your own chapter pictures (public/img/gl_ch<N>_1.jpg … gl_ch<N>_10.jpg) take turns every 20 s; without them, the scene picture with the moving camera
function ownPictures(prefix: string, ch: number, set: (f: (o: string[]) => string[]) => void, alive: () => boolean) {
  for (let k = 1; k <= 10; k++) { const src = `./img/${prefix}ch${ch}_${k}.jpg`; const im = new Image(); im.onload = () => alive() && set((o) => [...o, src].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }))); im.src = src; } // bounds: 10 pictures a chapter
}
function ChapterStill({ ch, period, face }: { ch: number; period: string; face: [number, number] | null }) {
  const [own, setOwn] = useState<string[]>([]);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true; setOwn([]);
    ownPictures('gl_', ch, setOwn, () => live);
    return () => { live = false; };
  }, [ch]);
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 20000); return () => clearInterval(t); }, []);
  if (!own.length) return <Camera src={sceneArt(ch, period)} face={face} onFace={!!face} />;
  return <Camera src={own[n % own.length]} face={null} onFace={false} />;
}

export function PastimeStage({ item, period, hi }: { item: Item; period: string; hi: boolean }) {
  const l = item.line;
  const narr = !l.k || l.k === 'nar' || l.k === 'verse' || ['narrator', 'unnamed'].includes(l.who);
  const narrator = (isBookKey(period) && bookOf(period)?.narrator) || 'kasturi'; // Govinda-līlāmṛta: Kastūrī Mañjarī, the author
  const who = narr ? narrator : l.who;
  const scene = sceneKey(item.ch);
  const face = narr ? null : faceFor(scene, who);
  const ring = useRef<HTMLDivElement>(null);
  useGlow(ring, true);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <ClipLoop names={[1, 2, 3].map((n) => `./video/ch${item.ch}_${n}.mp4`)} fallback={<ChapterStill ch={item.ch} period={period} face={face} />} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 pointer-events-none" />
      <Petals />
      <div className="absolute top-14 inset-x-3 truncate text-center text-sm md:text-base text-[#FFE7A8] font-semibold drop-shadow">{hi ? 'गोविन्द-लीलामृत' : 'Govinda-līlāmṛta'} · {item.ch} · {item.title}</div>
      {/* speaker at the top left; the words are shown above the buttons (Companion), never behind them */}
      <div className="absolute left-3 top-24 md:left-5 md:top-24 flex flex-wrap items-center gap-2 max-w-[90%]">
        {!face && <div ref={ring} className="rounded-full transition-transform duration-75 shrink-0"><Medallion who={who} hi={hi} /></div>}
        <span className="rounded-full bg-black/50 px-3 py-0.5 text-white font-bold">{nameOf(who, hi).replace(/\s*[(（][^)）]*[)）]\s*/g, ' ').trim()}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${voiceKind === 'live' ? 'bg-emerald-600/80 text-white' : 'bg-amber-500/90 text-black'}`}>{voiceKind === 'live' ? (liveModel && !/3\.\d/.test(liveModel) ? (hi ? 'Google आवाज़ (पुराना मॉडल)' : 'Google voice (older model)') : (hi ? 'Google आवाज़' : 'Google voice')) : (hi ? 'बैकअप आवाज़' : 'Backup voice')}</span>
      </div>
    </div>
  );
}

// the other books: your pictures public/img/<initials>_ch<N>_1.jpg (vk_, sk_, gd_) … _10.jpg take turns; without them, Śrī Rādhe's stage
export function BookStage({ book, ch, period }: { book: string; ch: number; period: string }) {
  const [own, setOwn] = useState<string[]>([]);
  const [n, setN] = useState(0);
  useEffect(() => { let live = true; setOwn([]); ownPictures(book.split('-').map((w) => w[0] || '').join('') + '_', ch, setOwn, () => live); /* vilapa-kusumanjali → vk_ */ return () => { live = false; }; }, [book, ch]);
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 20000); return () => clearInterval(t); }, []);
  if (!own.length) return <RadheStage period={period} words="" awake />;
  return <div className="absolute inset-0"><Camera src={own[n % own.length]} face={null} onFace={false} /></div>;
}

// Śrī Rādhe speaking to you from Goloka
export function RadheStage({ period, words, awake }: { period: string; words: string; awake: boolean }) {
  const face = useRef<HTMLDivElement>(null);
  const [f, setF] = useState(0);
  useGlow(face, true);
  useEffect(() => { const t = setInterval(() => setF((x) => (x + 1) % RADHE_FACES.length), 45000); return () => clearInterval(t); }, []);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <ClipLoop names={[`./video/radhe_${period}.mp4`, './video/radhe_1.mp4', './video/radhe_2.mp4', './video/radhe_3.mp4', './video/radhe_4.mp4']} fallback={<RadheStill period={period} face={face} f={f} awake={awake} />} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />
      <Petals />
      {!!words && <div className="absolute bottom-20 inset-x-3 md:inset-x-[14%] rounded-2xl bg-black/50 px-5 py-3 text-white text-lg leading-relaxed">{words}</div>}
    </div>
  );
}
function RadheStill({ period, face, f, awake }: { period: string; face: React.RefObject<HTMLDivElement | null>; f: number; awake: boolean }) {
  return (
    <div className="absolute inset-0">
      <Scene src={`./img/k_${period}.jpg`} />
      <div className="absolute left-3 top-12 md:left-5 md:top-14">
        <div ref={face} className={`w-20 h-20 md:w-28 md:h-28 rounded-full overflow-hidden border-4 border-[#E8C26A] shadow-xl transition-transform duration-75 ${awake ? '' : 'opacity-85'}`}>
          <img key={f} src={RADHE_FACES[f]} alt="श्री राधे" className="w-full h-full object-cover animate-[breathe_6s_ease-in-out_infinite]" />
        </div>
      </div>
    </div>
  );
}
