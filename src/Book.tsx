// The book view: choose any period and chapter, tap any part, and it is read from there in each person's voice.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KALAS, kalaAt, type KalaKey } from './kala';
import { items } from './pastime';
import { nameOf } from './voices';
import { ui, runPastime, stopNow } from './live';
import { BOOKS, bookOf, isBookKey } from './library';

export function Book({ hi, onClose, onPick, at }: { hi: boolean; onClose: () => void; onPick?: (key: string, at: number) => void; at?: { key: string; ch: number; i: number } | null }) { // at: where the laptop is reading (phone remote) // onPick: the phone remote sends the choice to the laptop instead of reading here
  const [k, setK] = useState<KalaKey>((at && !isBookKey(at.key) && (at.key as KalaKey)) || (ui.line && !isBookKey(ui.period) && (ui.period as KalaKey)) || kalaAt().k);
  const [src, setSrc] = useState<string>(at ? (isBookKey(at.key) ? at.key : 'gl') : ui.line && isBookKey(ui.period) ? ui.period : 'gl'); // 'gl' = Govinda-līlāmṛta by periods; else 'book:<id>'
  const key = src === 'gl' ? k : src;
  const list = useMemo(() => items(key), [key, hi]);
  const chapters = useMemo(() => [...new Set(list.map((x) => x.ch))], [list]);
  const [ch, setCh] = useState<number>(at?.ch ?? ui.line?.ch ?? chapters[0]);
  useEffect(() => { if (!chapters.includes(ch)) setCh(chapters[0]); }, [chapters]);
  const box = useRef<HTMLDivElement>(null);
  const playing = at ? (at.key === key ? { ch: at.ch, i: at.i } : null) : ui.state === 'pastime' && ui.line && ui.period === key ? ui.line : null;
  useEffect(() => { // the laptop moved on (phone remote): show its book and chapter
    if (!at) return;
    if (isBookKey(at.key)) setSrc(at.key); else { setSrc('gl'); setK(at.key as KalaKey); }
    setCh(at.ch);
  }, [at?.key, at?.ch, at?.i]);
  useEffect(() => { // follow the line being read
    if (playing && playing.ch === ch) box.current?.querySelector(`[data-i="${playing.i}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [playing?.ch, playing?.i, ch, key]); // scrolls only when the line, chapter or book changes

  const rows = list.map((it, idx) => ({ it, idx })).filter((r) => r.it.ch === ch);
  const title = rows[0]?.it.title || '';
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#FFF7FB] text-[#3A1630]">
      <header className="flex items-center justify-between px-4 py-3 border-b border-[#F3C6DD]">
        <b className="text-[#D9127F] text-lg">📖 {src === 'gl' ? (hi ? 'गोविन्द-लीलामृत' : 'Govinda-līlāmṛta') : hi ? bookOf(src)!.title_hi : bookOf(src)!.title}</b>
        <div className="flex gap-2">
          {ui.state === 'pastime' && <button onClick={stopNow} className="rounded-full px-4 py-1 bg-[#D9127F] text-white font-semibold">■ {hi ? 'रोको' : 'Pause'}</button>}
          <button onClick={onClose} className="rounded-full px-4 py-1 border border-[#D9127F] text-[#D9127F] font-semibold">✕</button>
        </div>
      </header>
      {BOOKS.length > 0 && <div className="flex gap-2 overflow-x-auto whitespace-nowrap shrink-0 px-4 pb-1 [scrollbar-width:thin] pt-3">
        {[{ key: 'gl', label: hi ? 'गोविन्द-लीलामृत' : 'Govinda-līlāmṛta' }, ...BOOKS.map((b) => ({ key: b.key, label: hi ? b.title_hi : b.title }))].map((b) => (
          <button key={b.key} onClick={() => setSrc(b.key)} className={`shrink-0 rounded-full px-3 py-1 text-sm border ${src === b.key ? 'bg-[#3A1630] text-white border-[#3A1630]' : 'bg-white text-[#3A1630] border-[#C9A9BC]'}`}>📚 {b.label}</button>
        ))}
      </div>}
      {src === 'gl' && <div className="flex gap-2 overflow-x-auto whitespace-nowrap shrink-0 px-4 pb-1 [scrollbar-width:thin] pt-3">
        {KALAS.map((x) => (
          <button key={x.k} onClick={() => setK(x.k)} className={`shrink-0 rounded-full px-3 py-1 text-sm border ${x.k === k ? 'bg-[#D9127F] text-white border-[#D9127F]' : 'bg-white text-[#D9127F] border-[#F3C6DD]'}`}>{hi ? x.hi : x.en}</button>
        ))}
      </div>}
      <div className="flex gap-2 overflow-x-auto whitespace-nowrap shrink-0 px-4 pb-1 [scrollbar-width:thin] pt-2">
        {chapters.map((c) => (
          <button key={c} onClick={() => setCh(c)} className={`shrink-0 rounded-full px-3 py-1 text-sm border ${c === ch ? 'bg-[#B8860B] text-white border-[#B8860B]' : 'bg-white text-[#B8860B] border-[#E9D49A]'}`}>{hi ? 'अध्याय ' : 'Ch. '}{c}</button>
        ))}
      </div>
      <p className="px-4 pt-2 text-sm text-[#7A5A6E]">{title}</p>
      <p className="px-4 pb-2 text-sm text-[#B8860B]">{onPick ? (hi ? '👆 किसी भी हिस्से को छुओ — लैपटॉप वहीं से सुनाएगा' : '👆 Tap any part — the laptop reads it from there') : (hi ? '👆 किसी भी हिस्से को छुओ — वहीं से सुनो' : '👆 Tap any part to hear it from there')}</p>
      <div ref={box} className="flex-1 overflow-y-auto px-4 pb-8 space-y-2">
        {!rows.length && <p className="text-[#7A5A6E]">{hi ? 'यहाँ अभी कोई पाठ नहीं है।' : 'No text here yet.'}</p>}
        {rows.map(({ it, idx }) => {
          const l = it.line;
          const kind = l.k || (l.who === 'note' ? 'note' : 'nar');
          const on = playing && playing.ch === it.ch && playing.i === it.i;
          const label = kind === 'verse' ? (hi ? 'श्लोक' : 'Verse') : kind === 'note' ? (hi ? 'टिप्पणी' : 'Footnote') : kind === 'dlg' ? nameOf(l.who, hi) : (hi ? 'वर्णन' : 'Narration');
          const style = kind === 'verse' ? 'bg-[#FFF6DD] border border-[#B8860B] text-center'
            : kind === 'note' ? 'bg-[#F4F1EA] border border-dashed border-[#B9A98A] text-sm italic'
            : kind === 'dlg' ? 'bg-[#FFE3F0] border-l-4 border-[#D9127F] ml-4' : 'bg-white';
          return (
            <div key={idx} data-i={it.i} onClick={() => kind !== 'note' && (onPick ? onPick(key, idx) : runPastime(key, 'at', idx))}
              className={`rounded-2xl p-3 ${style} ${kind !== 'note' ? 'cursor-pointer hover:brightness-95' : ''} ${on ? 'ring-2 ring-[#D9127F]' : ''}`}>
              <div className="text-xs font-bold text-[#D9127F] text-left">{label}{l.v ? ` · ${it.ch}.${l.v}` : ''}</div>
              {kind === 'verse' && l.d && <div className="text-lg leading-8">{l.d}</div>}
              {!(kind === 'verse' && l.d && hi) && <div className={kind === 'verse' && l.d ? 'text-sm text-[#7A5A6E] italic' : ''}>{kind === 'verse' && l.d ? l.t : (hi && l.h) || l.t}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
