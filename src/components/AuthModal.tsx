import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/src/lib/supabase';
import { syncEmailAudience, triggerOnboardingEmail } from '@/src/lib/emailAudience';
import { X, Mail, Apple, Chrome, ChevronLeft, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStep?: AuthStep;
}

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

  const resetState = () => {
    setStep('initial');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setLoading(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    setStep(initialStep);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setLoading(false);
    setError(null);
    setAgreed(false);
  }, [isOpen, initialStep]);

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('ConfiguraÃ§Ã£o do Google ausente. Adicione VITE_GOOGLE_CLIENT_ID.');
      return;
    }
    const redirectUri = `${window.location.origin}/api/auth/callback`;
    const scope = 'openid profile email';
    const responseType = 'code';
    
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=${responseType}&scope=${encodeURIComponent(scope)}`;
    
    window.location.href = authUrl;
  };

  const checkEmailAndProceed = async () => {
    if (!email) return;
    setLoading(true);
    setError(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      console.log('Verificando existÃªncia do e-mail:', normalizedEmail);
      
      // Verificamos se o e-mail existe na tabela profiles
      // Importante: a tabela profiles deve ter uma polÃ­tica SELECT pÃºblica
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, email')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (profileError) {
        console.error('Erro ao verificar perfil:', profileError);
        // Se houver erro de permissÃ£o ou outro, tentamos prosseguir para login por padrÃ£o
        // para evitar que usuÃ¡rios existentes fiquem presos no registro
        setStep('login');
      } else if (data) {
        console.log('UsuÃ¡rio encontrado no profiles:', data);
        // Se encontrou o perfil, vai para a tela de login (pedir senha)
        setStep('login');
      } else {
        console.log('UsuÃ¡rio nÃ£o encontrado no profiles, indo para registro');
        // Se nÃ£o encontrar no perfil, Ã© um usuÃ¡rio novo
        setStep('register');
      }
    } catch (err) {
      console.error('Erro inesperado na verificaÃ§Ã£o:', err);
      setStep('login'); // Fallback para login em caso de erro fatal
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (password !== confirmPassword) {
      setError('As senhas nÃ£o coincidem');
      return;
    }
    if (!agreed) {
      setError('VocÃª precisa aceitar os termos');
      return;
    }

    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          full_name: normalizedEmail.split('@')[0],
        },
        emailRedirectTo: window.location.origin
      }
    });

    if (signUpError) {
      setError(signUpError.message);
    } else if (signUpData.user) {
      // Criamos o perfil manualmente para garantir que a verificaÃ§Ã£o de e-mail funcione depois
      await supabase.from('profiles').upsert({
        id: signUpData.user.id,
        email: normalizedEmail,
        full_name: normalizedEmail.split('@')[0],
        updated_at: new Date().toISOString(),
      });
      await syncEmailAudience({
        email: normalizedEmail,
        user_id: signUpData.user.id,
        full_name: normalizedEmail.split('@')[0],
        source: 'email_signup',
        account_status: 'registered',
        newsletter_status: 'not_subscribed',
        marketing_consent: false,
        metadata: {
          signup_method: 'email_password',
        },
      }).catch((audienceError) => {
        console.warn('Falha ao sincronizar email_audience no cadastro:', audienceError);
      });
      await triggerOnboardingEmail(normalizedEmail, 'signup_pending').catch((emailError) => {
        console.warn('Falha ao disparar onboarding de cadastro:', emailError);
      });
      setStep('confirmation-sent');
    }
    setLoading(false);
  };

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    const { data: signInData, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      console.error('Erro ao entrar:', error);
      setError('Senha incorreta ou erro ao entrar. Verifique se seu e-mail foi confirmado.');
    } else if (signInData.user) {
      // Garantir que o perfil existe no banco ao logar
      // Isso ajuda a sincronizar usuÃ¡rios antigos que nÃ£o tinham registro no profiles
      await supabase.from('profiles').upsert({
        id: signInData.user.id,
        email: email.trim().toLowerCase(),
        updated_at: new Date().toISOString(),
      });
      await syncEmailAudience({
        email: email.trim().toLowerCase(),
        user_id: signInData.user.id,
        full_name: signInData.user.user_metadata?.full_name || email.trim().toLowerCase().split('@')[0],
        source: 'email_login',
        account_status: 'registered',
        newsletter_status: 'not_subscribed',
        marketing_consent: false,
        confirmed_account_at: new Date().toISOString(),
        metadata: {
          login_method: 'email_password',
        },
      }).catch((audienceError) => {
        console.warn('Falha ao sincronizar email_audience no login:', audienceError);
      });
      await triggerOnboardingEmail(email.trim().toLowerCase(), 'welcome').catch((emailError) => {
        console.warn('Falha ao disparar onboarding de login:', emailError);
      });
      handleClose();
    }
    setLoading(false);
  };

  if (!isOpen) return null;

  return createPortal((
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto p-4 md:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm"
      />
      
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="relative my-auto w-full max-w-[28rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.18)]"
      >
        <div className="relative border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-start justify-between">
            <div className="w-10">
              {step !== 'initial' && (
                <button
                  onClick={() => setStep(step === 'email-entry' ? 'initial' : 'email-entry')}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <ChevronLeft size={18} />
                </button>
              )}
            </div>

            <div className="flex-1" />

            <div className="w-10 flex justify-end">
              <button
                onClick={handleClose}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 md:p-7">
          <AnimatePresence mode="wait">
            {step === 'initial' && (
              <motion.div
                key="initial"
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -20, opacity: 0 }}
                className="text-center"
              >
                <h2 className="mb-4 text-xl font-semibold leading-tight text-slate-950">
                  Libere o seu acesso gratuito e <br /> ilimitado Ã s melhores promoÃ§Ãµes
                </h2>

                <p className="mb-6 text-sm leading-relaxed text-slate-600">
                  Entre para salvar favoritos, acompanhar ofertas e acessar sua conta em segundos.
                </p>

                <button 
                  onClick={() => setStep('email-entry')}
                  className="mb-3 flex h-14 w-full items-center justify-center gap-3 rounded-xl border border-[var(--color-cta)] bg-[var(--color-cta)] font-bold text-white transition-all hover:bg-[var(--color-cta-dark)]"
                >
                  <Mail size={20} className="text-white" />
                  Continuar com E-mail
                </button>

                <button 
                  onClick={handleGoogleLogin}
                  className="mb-6 flex h-14 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 transition-all hover:bg-slate-50"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="20px" height="20px">
                    <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
                    <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
                    <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/>
                    <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
                  </svg>
                  Fazer Login com o Google
                </button>

                <p className="text-[11px] font-medium text-slate-400">
                  Ao continuar, vocÃª concorda com os <br />
                  <a href="/termos-de-uso" className="underline">Termos de uso</a> e <a href="/politica-de-privacidade" className="underline">PolÃ­tica de privacidade</a>
                </p>
              </motion.div>
            )}

            {step === 'email-entry' && (
              <motion.div
                key="email"
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -20, opacity: 0 }}
              >
                <h2 className="mb-2 text-center text-2xl font-semibold text-slate-950">Entrar ou criar conta</h2>
                <p className="mb-6 text-center text-sm text-slate-500">Digite seu e-mail para continuar.</p>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Seu e-mail</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Insira seu e-mail"
                      className="h-14 w-full rounded-xl border border-slate-200 bg-white px-5 font-bold text-slate-800 transition-all outline-none focus:border-blue-300 focus:bg-white"
                    />
                  </div>
                  <button
                    onClick={checkEmailAndProceed}
                    disabled={loading || !email}
                    className="h-14 w-full rounded-xl bg-[var(--color-cta)] text-sm font-black text-white transition-all hover:bg-[var(--color-cta-dark)] disabled:opacity-50"
                  >
                    {loading ? 'Verificando...' : 'Continuar com e-mail'}
                  </button>
                </div>
              </motion.div>
            )}

            {(step === 'register' || step === 'login') && (
              <motion.div
                key="form"
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -20, opacity: 0 }}
              >
                <h2 className="mb-2 text-center text-2xl font-semibold text-slate-950">
                  {step === 'register' ? 'Crie sua conta' : 'Bem-vindo de volta'}
                </h2>
                <p className="mb-6 text-center text-sm text-slate-500">
                  {step === 'register' ? 'Complete seu cadastro para liberar o acesso.' : 'Digite sua senha para entrar na sua conta.'}
                </p>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Seu e-mail</label>
                    <input
                      type="email"
                      value={email}
                      disabled
                      className="h-14 w-full rounded-xl border border-slate-200 bg-slate-100 px-5 font-bold text-slate-500"
                    />
                  </div>

                  <div className="relative">
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Sua senha</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢"
                      className="h-14 w-full rounded-xl border border-slate-200 bg-white px-5 font-bold text-slate-800 outline-none focus:border-blue-300 focus:bg-white"
                    />
                    <button 
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-[42px] text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>

                  {step === 'register' && (
                    <div className="relative">
                      <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Confirme a senha</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢"
                        className="h-14 w-full rounded-xl border border-slate-200 bg-white px-5 font-bold text-slate-800 outline-none focus:border-blue-300 focus:bg-white"
                      />
                    </div>
                  )}

                  {error && (
                    <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-xs font-bold text-red-500">
                      <AlertCircle size={16} />
                      {error}
                    </div>
                  )}

                  {step === 'register' && (
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input 
                        type="checkbox" 
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                        className="mt-1 w-5 h-5 rounded border-2 border-gray-200 text-primary focus:ring-primary" 
                      />
                      <span className="text-[11px] text-gray-500 font-medium leading-tight">
                        Confirmo que li, aceito e concordo com os <a href="/termos-de-uso" className="underline font-bold text-gray-900">Termos de uso</a> e a <a href="/politica-de-privacidade" className="underline font-bold text-gray-900">PolÃ­tica de privacidade</a> da Rede Brasil Ofertas.
                      </span>
                    </label>
                  )}

                  <button
                    onClick={step === 'register' ? handleSignUp : handleSignIn}
                    disabled={loading || (step === 'register' && (!password || !confirmPassword || !agreed))}
                    className="h-14 w-full rounded-xl bg-[var(--color-cta)] text-sm font-black text-white transition-all hover:bg-[var(--color-cta-dark)] disabled:opacity-50"
                  >
                    {loading ? 'Processando...' : 'Continuar'}
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'confirmation-sent' && (
              <motion.div
                key="confirmation"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-center py-4"
              >
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-yellow-50">
                  <Mail size={40} className="text-yellow-600" />
                </div>
                <h2 className="text-2xl font-black text-gray-900 mb-4">Confirme seu email</h2>
                <p className="text-gray-500 font-medium mb-8 leading-relaxed">
                  OlÃ¡! Tudo bem por aÃ­? Esperamos que sim!<br /><br />
                  Para ativarmos a sua conta na <strong>Rede Brasil Ofertas</strong>, precisamos que vocÃª confirme o seu endereÃ§o de email: <strong>{email}</strong>
                </p>
                <div className="mb-8 rounded-xl bg-yellow-50 p-4">
                  <p className="text-xs text-yellow-700 font-bold">
                    Verifique sua caixa de entrada e spam. O link expira em 24 horas.
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="h-14 w-full rounded-xl bg-primary text-sm font-black text-gray-900 transition-all shadow-lg shadow-yellow-100 hover:scale-[1.01] active:scale-[0.99]"
                >
                  Entendi, vou verificar!
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  ), document.body);
}


