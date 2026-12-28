import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, configured } from './supabase';
import { useSettings, setSettings, myName } from './store';
import { Companion } from './Companion';
import { helper, startRemote } from './remote';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session), (e) => { console.warn('session load failed', e?.message); setSession(null); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!configured) return <Center><p className="text-[#3A1630]">Supabase is not set up for this build. See SETUP-GUIDE.md (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).</p></Center>;
  if (session === undefined) return <Center><p className="text-[#D9127F]">श्री राधे…</p></Center>;
  if (helper.hidden()) return session ? <Waiting /> : null; // started hidden with Windows: silent, only listening to the phone
  return session ? <Companion /> : <SignIn />;
}

// the hidden helper: no voice, no microphone; any phone command opens the full app, which then does the command
function Waiting() {
  useEffect(() => { startRemote(() => { helper.show(); }); }, []);
  return null;
}

const Center = ({ children }: { children: React.ReactNode }) => <div className="min-h-full flex items-center justify-center p-6 text-center">{children}</div>;

function SignIn() {
  const lang = useSettings().lang;
  const hi = lang === 'hi';
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email) || pass.length < 6) return setMsg(hi ? 'ईमेल और पासवर्ड (कम से कम 6 अक्षर) लिखो।' : 'Enter your email and password (at least 6 characters).');
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    setBusy(false);
    if (error) { console.warn('sign in failed', error.message); setMsg(error.message); }
  }
  return (
    <Center>
      <form onSubmit={go} className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-sm">
        <img src="./img/logo.jpg" alt="" className="w-36 h-36 rounded-full object-cover mx-auto border-4 border-[#B8860B]" />
        <h1 className="text-3xl font-bold text-[#D9127F] mt-3">{hi ? 'श्री राधे' : 'Śrī Rādhe'}</h1>
        <p className="text-[#7A5A6E] mb-2">{hi ? `${myName(true)}, भीतर आओ` : `Come in, ${myName(false)}`}</p>
        <div className="flex justify-center gap-2 mb-4">{(['en', 'hi'] as const).map((l) => <button type="button" key={l} onClick={() => setSettings((x) => ({ ...x, lang: l }))} className={`rounded-full px-3 py-0.5 text-sm font-semibold border border-[#D9127F] ${lang === l ? 'bg-[#D9127F] text-white' : 'text-[#D9127F]'}`}>{l === 'en' ? 'English' : 'हिन्दी'}</button>)}</div>
        <input className="w-full rounded-xl border border-[#F3C6DE] px-4 py-3 mb-3" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <div className="flex gap-2 mb-3">
          <input className="flex-1 rounded-xl border border-[#F3C6DE] px-4 py-3" type={show ? 'text' : 'password'} placeholder="Password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
          <button type="button" className="px-3 rounded-xl border border-[#F3C6DE] text-[#D9127F]" onClick={() => setShow(!show)}>{show ? (hi ? 'छिपाओ' : 'Hide') : (hi ? 'दिखाओ' : 'Show')}</button>
        </div>
        <button disabled={busy} className="w-full rounded-xl bg-[#D9127F] text-white py-3 font-semibold disabled:opacity-60">{busy ? '…' : hi ? 'प्रवेश करो' : 'Sign in'}</button>
        {!!msg && <p className="text-sm text-[#D9127F] mt-3">{msg}</p>}
      </form>
    </Center>
  );
}
