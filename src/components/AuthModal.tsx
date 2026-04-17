
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { auth } from '@/src/lib/auth';
import { syncEmailAudience, triggerOnboardingEmail } from '@/src/lib/emailAudience';
import { X, Mail, Apple, Chrome, ChevronLeft, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AuthModalProps { isOpen: boolean; onClose: () => void; initialStep?: AuthStep; }
type AuthStep = 'initial' | 'email-entry' | 'register' | 'login' | 'confirmation-sent';

export function AuthModal({ isOpen, onClose, initialStep = 'initial' }: AuthModalProps) {
  const [step, setStep] = useState<AuthStep>('initial');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const handleClose = () => { setStep('initial'); setEmail(''); setPassword(''); setConfirmPassword(''); setError(null); setLoading(false); onClose(); };

  useEffect(() => { if (isOpen) setStep(initialStep); }, [isOpen, initialStep]);

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) { setError('Google Client ID faltando'); return; }
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(window.location.origin + '/api/auth/callback')}&response_type=code&scope=openid%20profile%20email`;
  };

  const checkEmailAndProceed = async () => {
    if (!email) return;
    setLoading(true);
    try {
      const res = await fetch('/api/profiles-check-email', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
      const data = await res.json();
      setStep(data.exists ? 'login' : 'register');
    } catch (e) { setStep('login'); }
    finally { setLoading(false); }
  };

  const handleSignUp = async () => {
    if (password !== confirmPassword) { setError('Senhas não coincidem'); return; }
    if (!agreed) { setError('Aceite os termos'); return; }
    setLoading(true);
    const { error: err } = await auth.signUp({ email: email.trim(), password, options: { data: { full_name: email.split('@')[0] } } });
    if (err) setError(err.error || 'Falha no cadastro');
    else setStep('confirmation-sent');
    setLoading(false);
  };

  const handleSignIn = async () => {
    setLoading(true);
    const { error: err } = await auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError('Credenciais inválidas');
    else handleClose();
    setLoading(false);
  };

  if (!isOpen) return null;

  return createPortal((
    <div className="fixed inset-0 z-[100] grid place-items-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={handleClose} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative w-full max-w-[26rem] bg-white rounded-3xl shadow-2xl overflow-hidden p-8">
        <button onClick={handleClose} className="absolute right-6 top-6 text-slate-300 hover:text-slate-600"><X size={20} /></button>
        <AnimatePresence mode="wait">
          {step === 'initial' && (
            <motion.div key="1" initial={{ x: 20 }} animate={{ x: 0 }} className="text-center">
              <h2 className="text-2xl font-black text-slate-900 mb-4">Bem-vindo(a)!</h2>
              <p className="text-sm text-slate-500 mb-8 font-medium">Salve ofertas, comente e receba novidades exclusivas.</p>
              <button onClick={() => setStep('email-entry')} className="w-full h-14 bg-[#0B1B4D] text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-black transition-all shadow-xl"><Mail size={20} /> Entrar com E-mail</button>
              <button onClick={handleGoogleLogin} className="w-full h-14 bg-white border-2 border-slate-100 mt-4 rounded-2xl font-black text-slate-700 flex items-center justify-center gap-3 hover:bg-slate-50">Google Academy</button>
            </motion.div>
          )}
          {step === 'email-entry' && (
            <motion.div key="2" initial={{ x: 20 }} animate={{ x: 0 }}>
              <button onClick={() => setStep('initial')} className="mb-6 text-slate-400 font-black text-xs flex items-center gap-1 uppercase tracking-widest"><ChevronLeft size={14} /> Voltar</button>
              <h2 className="text-2xl font-black text-slate-900 mb-8">Qual seu e-mail?</h2>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="exemplo@email.com" className="w-full h-14 bg-slate-50 rounded-2xl px-6 border-2 border-transparent focus:border-blue-100 outline-none font-bold mb-4" />
              <button onClick={checkEmailAndProceed} disabled={loading || !email} className="w-full h-14 bg-[#0B1B4D] text-white rounded-2xl font-black">{loading ? 'Verificando...' : 'Continuar'}</button>
            </motion.div>
          )}
          {(step === 'login' || step === 'register') && (
            <motion.div key="3" initial={{ x: 20 }} animate={{ x: 0 }}>
              <h2 className="text-2xl font-black text-slate-900 mb-2">{step === 'login' ? 'Olá de novo!' : 'Crie sua conta'}</h2>
              <p className="text-sm text-slate-400 font-medium mb-8">{email}</p>
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="w-full h-14 bg-slate-50 rounded-2xl px-6 border-2 border-transparent focus:border-blue-100 outline-none font-bold mb-4" />
              {step === 'register' && <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirme a senha" className="w-full h-14 bg-slate-50 rounded-2xl px-6 border-2 border-transparent focus:border-blue-100 outline-none font-bold mb-4" />}
              {error && <div className="text-red-500 text-xs font-black mb-4 flex items-center gap-1"><AlertCircle size={14} /> {error}</div>}
              {step === 'register' && <label className="flex gap-2 items-center mb-6 cursor-pointer"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="w-5 h-5 rounded border-2 border-slate-200" /><span className="text-[10px] text-slate-400 font-bold uppercase leading-tight">Aceito os termos e política de privacidade.</span></label>}
              <button onClick={step === 'login' ? handleSignIn : handleSignUp} disabled={loading} className="w-full h-14 bg-[#0B1B4D] text-white rounded-2xl font-black">{loading ? 'Processando...' : 'Entrar'}</button>
            </motion.div>
          )}
          {step === 'confirmation-sent' && (
            <motion.div key="4" className="text-center">
              <CheckCircle2 size={64} className="text-green-500 mx-auto mb-6" />
              <h2 className="text-2xl font-black text-slate-900 mb-4">Conta criada!</h2>
              <p className="text-sm text-slate-500 mb-8 font-medium">Verifique seu e-mail para confirmar o cadastro e começar a usar.</p>
              <button onClick={handleClose} className="w-full h-14 bg-slate-900 text-white rounded-2xl font-black">Entendido</button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  ), document.body);
}
