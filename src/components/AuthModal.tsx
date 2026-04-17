import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { auth } from '@/src/lib/auth';
import { X, Mail, ChevronLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AuthModalProps { isOpen: boolean; onClose: () => void; initialStep?: AuthStep; }
type AuthStep = 'initial' | 'email-entry' | 'register' | 'login' | 'confirmation-sent';

export function AuthModal({ isOpen, onClose, initialStep = 'initial' }: AuthModalProps) {
  const [step, setStep] = useState<AuthStep>('initial');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const handleClose = () => { 
    setStep('initial'); 
    setEmail(''); 
    setPassword(''); 
    setConfirmPassword(''); 
    setError(null); 
    setLoading(false); 
    onClose(); 
  };

  useEffect(() => { if (isOpen) setStep(initialStep); }, [isOpen, initialStep]);

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) { setError('Google Client ID indisponível'); return; }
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
    if (password !== confirmPassword) { setError('As senhas não coincidem'); return; }
    if (!agreed) { setError('É necessário aceitar os termos'); return; }
    setLoading(true);
    const { error: err } = await auth.signUp({ email: email.trim(), password, options: { data: { full_name: email.split('@')[0] } } });
    if (err) setError(err.error || 'Falha ao criar conta');
    else setStep('confirmation-sent');
    setLoading(false);
  };

  const handleSignIn = async () => {
    setLoading(true);
    const { error: err } = await auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError('E-mail ou senha inválidos');
    else handleClose();
    setLoading(false);
  };

  if (!isOpen) return null;

  return createPortal((
    <div className="fixed inset-0 z-[100] grid place-items-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={handleClose} className="absolute inset-0 bg-black/20 backdrop-blur-sm" />
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }} 
        animate={{ scale: 1, opacity: 1, y: 0 }} 
        className="relative w-full max-w-[400px] bg-white rounded-[32px] shadow-2xl overflow-hidden p-10"
      >
        <button onClick={handleClose} className="absolute right-8 top-8 text-gray-300 hover:text-gray-900 transition-colors"><X size={24} /></button>
        
        <AnimatePresence mode="wait">
          {step === 'initial' && (
            <motion.div key="initial" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="text-center space-y-6">
              <div className="space-y-2">
                <h2 className="text-3xl font-black text-gray-900 tracking-tight">Bem-vindo(a)!</h2>
                <p className="text-sm text-gray-400 font-medium">Economize, favorite ofertas e participe da nossa comunidade.</p>
              </div>
              <div className="space-y-3 pt-4">
                <button 
                  onClick={() => setStep('email-entry')} 
                  className="w-full h-14 bg-blue-600 text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20"
                >
                  <Mail size={20} /> Entrar com E-mail
                </button>
                <button 
                  onClick={handleGoogleLogin} 
                  className="w-full h-14 bg-white border border-gray-100 rounded-2xl font-bold text-gray-700 flex items-center justify-center gap-3 hover:bg-gray-50 transition-all shadow-sm"
                >
                  <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" /> Continuar com Google
                </button>
              </div>
            </motion.div>
          )}

          {step === 'email-entry' && (
            <motion.div key="email" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="space-y-6">
              <button onClick={() => setStep('initial')} className="text-gray-400 font-bold text-xs flex items-center gap-1 hover:text-gray-900 transition-colors">
                <ChevronLeft size={14} /> Voltar
              </button>
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">Qual o seu e-mail?</h2>
                <p className="text-sm text-gray-400 font-medium">Usaremos seu e-mail para acessar sua conta.</p>
              </div>
              <input 
                type="email" 
                autoFocus
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="nome@email.com" 
                className="w-full h-14 bg-gray-50 rounded-2xl px-6 border border-transparent focus:border-blue-200 focus:bg-white outline-none font-bold transition-all" 
              />
              <button 
                onClick={checkEmailAndProceed} 
                disabled={loading || !email} 
                className="w-full h-14 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50"
              >
                {loading ? 'Verificando...' : 'Continuar'}
              </button>
            </motion.div>
          )}

          {(step === 'login' || step === 'register') && (
            <motion.div key="password" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="space-y-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">{step === 'login' ? 'Que bom te ver de novo!' : 'Crie sua senha'}</h2>
                <p className="text-sm text-gray-400 font-medium">{email}</p>
              </div>
              <div className="space-y-3">
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  autoFocus
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  placeholder="Sua senha" 
                  className="w-full h-14 bg-gray-50 rounded-2xl px-6 border border-transparent focus:border-blue-200 focus:bg-white outline-none font-bold transition-all" 
                />
                {step === 'register' && (
                  <input 
                    type="password" 
                    value={confirmPassword} 
                    onChange={(e) => setConfirmPassword(e.target.value)} 
                    placeholder="Confirme sua senha" 
                    className="w-full h-14 bg-gray-50 rounded-2xl px-6 border border-transparent focus:border-blue-200 focus:bg-white outline-none font-bold transition-all" 
                  />
                )}
              </div>
              {error && <div className="text-red-500 text-xs font-bold flex items-center gap-2 px-2"><AlertCircle size={14} /> {error}</div>}
              {step === 'register' && (
                <label className="flex gap-3 items-center cursor-pointer group">
                  <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="w-5 h-5 rounded-lg border-gray-200 text-blue-600 focus:ring-blue-500 transition-all" />
                  <span className="text-[11px] text-gray-400 font-medium leading-tight group-hover:text-gray-600 transition-colors">Aceito os termos e política de privacidade.</span>
                </label>
              )}
              <button 
                onClick={step === 'login' ? handleSignIn : handleSignUp} 
                disabled={loading} 
                className="w-full h-14 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20"
              >
                {loading ? 'Processando...' : step === 'login' ? 'Entrar' : 'Criar Conta'}
              </button>
            </motion.div>
          )}

          {step === 'confirmation-sent' && (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center space-y-6">
              <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-3xl mx-auto flex items-center justify-center">
                <CheckCircle2 size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">Tudo pronto!</h2>
                <p className="text-sm text-gray-400 font-medium">Enviamos um e-mail de confirmação. Verifique sua caixa de entrada para ativar sua conta.</p>
              </div>
              <button onClick={handleClose} className="w-full h-14 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all">Entendido</button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  ), document.body);
}
