import React, { useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { X, Mail, Apple, Chrome, ChevronLeft, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AuthStep = 'initial' | 'email-entry' | 'register' | 'login' | 'confirmation-sent';

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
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

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('Configuração do Google ausente. Adicione VITE_GOOGLE_CLIENT_ID.');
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
      console.log('Verificando existência do e-mail:', normalizedEmail);
      
      // Verificamos se o e-mail existe na tabela profiles
      // Importante: a tabela profiles deve ter uma política SELECT pública
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, email')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (profileError) {
        console.error('Erro ao verificar perfil:', profileError);
        // Se houver erro de permissão ou outro, tentamos prosseguir para login por padrão
        // para evitar que usuários existentes fiquem presos no registro
        setStep('login');
      } else if (data) {
        console.log('Usuário encontrado no profiles:', data);
        // Se encontrou o perfil, vai para a tela de login (pedir senha)
        setStep('login');
      } else {
        console.log('Usuário não encontrado no profiles, indo para registro');
        // Se não encontrar no perfil, é um usuário novo
        setStep('register');
      }
    } catch (err) {
      console.error('Erro inesperado na verificação:', err);
      setStep('login'); // Fallback para login em caso de erro fatal
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (password !== confirmPassword) {
      setError('As senhas não coincidem');
      return;
    }
    if (!agreed) {
      setError('Você precisa aceitar os termos');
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
      // Criamos o perfil manualmente para garantir que a verificação de e-mail funcione depois
      await supabase.from('profiles').upsert({
        id: signUpData.user.id,
        email: normalizedEmail,
        full_name: normalizedEmail.split('@')[0],
        updated_at: new Date().toISOString(),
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
      // Isso ajuda a sincronizar usuários antigos que não tinham registro no profiles
      await supabase.from('profiles').upsert({
        id: signInData.user.id,
        email: email.trim().toLowerCase(),
        updated_at: new Date().toISOString(),
      });
      handleClose();
    }
    setLoading(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="relative w-full max-w-md bg-white rounded-[2rem] overflow-hidden shadow-2xl"
      >
        {/* Header Image */}
        <div className="h-40 bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 relative flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 opacity-20">
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent scale-150" />
          </div>
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
            className="w-24 h-24 border-4 border-white/20 rounded-full flex items-center justify-center"
          >
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
              <div className="w-8 h-8 bg-orange-500 rounded-lg rotate-45" />
            </div>
          </motion.div>
          
          <button 
            onClick={handleClose}
            className="absolute top-6 right-6 p-2 bg-black/10 hover:bg-black/20 text-white rounded-full transition-colors"
          >
            <X size={20} />
          </button>

          {step !== 'initial' && (
            <button 
              onClick={() => setStep(step === 'email-entry' ? 'initial' : 'email-entry')}
              className="absolute top-6 left-6 p-2 bg-black/10 hover:bg-black/20 text-white rounded-full transition-colors"
            >
              <ChevronLeft size={20} />
            </button>
          )}
        </div>

        <div className="p-8">
          <AnimatePresence mode="wait">
            {step === 'initial' && (
              <motion.div
                key="initial"
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -20, opacity: 0 }}
                className="text-center"
              >
                <h2 className="text-xl font-black text-gray-900 mb-8 leading-tight">
                  Libere o seu acesso gratuito e <br /> ilimitado às melhores promoções
                </h2>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <button 
                    onClick={() => setStep('email-entry')}
                    className="flex items-center justify-center h-16 border-2 border-gray-100 rounded-3xl hover:border-primary/30 hover:bg-gray-50 transition-all"
                  >
                    <Mail size={24} className="text-gray-600" />
                  </button>
                  <button className="flex items-center justify-center h-16 border-2 border-gray-100 rounded-3xl hover:border-primary/30 hover:bg-gray-50 transition-all">
                    <Apple size={24} className="text-gray-900" />
                  </button>
                </div>

                <button 
                  onClick={handleGoogleLogin}
                  className="w-full h-16 border-2 border-gray-100 rounded-3xl flex items-center justify-center gap-3 font-bold text-gray-700 hover:border-primary/30 hover:bg-gray-50 transition-all mb-8"
                >
                  <Chrome size={20} className="text-red-500" />
                  Fazer Login com o Google
                </button>

                <p className="text-[11px] text-gray-400 font-medium">
                  Ao continuar, você concorda com os <br />
                  <a href="/termos-de-uso" className="underline">Termos de uso</a> e <a href="/politica-de-privacidade" className="underline">Política de privacidade</a>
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
                <h2 className="text-2xl font-black text-gray-900 mb-6 text-center">Login</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Seu e-mail</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Insira seu e-mail"
                      className="w-full h-14 px-6 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none font-bold transition-all"
                    />
                  </div>
                  <button
                    onClick={checkEmailAndProceed}
                    disabled={loading || !email}
                    className="w-full h-14 bg-gray-900 text-white rounded-2xl font-black text-sm hover:bg-gray-800 transition-all disabled:opacity-50"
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
                <h2 className="text-2xl font-black text-gray-900 mb-6 text-center">
                  {step === 'register' ? 'Crie sua conta' : 'Bem-vindo de volta'}
                </h2>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Seu e-mail</label>
                    <input
                      type="email"
                      value={email}
                      disabled
                      className="w-full h-14 px-6 bg-gray-100 border-2 border-gray-100 rounded-2xl text-gray-500 font-bold"
                    />
                  </div>

                  <div className="relative">
                    <label className="block text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Sua senha</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-14 px-6 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none font-bold"
                    />
                    <button 
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-[42px] text-gray-400 hover:text-gray-600"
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
                        placeholder="••••••••"
                        className="w-full h-14 px-6 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none font-bold"
                      />
                    </div>
                  )}

                  {error && (
                    <div className="flex items-center gap-2 text-red-500 text-xs font-bold bg-red-50 p-3 rounded-xl">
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
                        Confirmo que li, aceito e concordo com os <a href="#" className="underline font-bold text-gray-900">Termos de uso</a>, <a href="#" className="underline font-bold text-gray-900">Código de conduta</a> e <a href="#" className="underline font-bold text-gray-900">Política de privacidade</a> da Rede Brasil Ofertas.
                      </span>
                    </label>
                  )}

                  <button
                    onClick={step === 'register' ? handleSignUp : handleSignIn}
                    disabled={loading || (step === 'register' && (!password || !confirmPassword || !agreed))}
                    className="w-full h-14 bg-gray-900 text-white rounded-2xl font-black text-sm hover:bg-gray-800 transition-all disabled:opacity-50"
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
                <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Mail size={40} className="text-orange-500" />
                </div>
                <h2 className="text-2xl font-black text-gray-900 mb-4">Confirme seu email 🔥</h2>
                <p className="text-gray-500 font-medium mb-8 leading-relaxed">
                  Olá! Tudo bem por aí? Esperamos que sim!<br /><br />
                  Para ativarmos a sua conta na <strong>Rede Brasil Ofertas</strong>, precisamos que você confirme o seu endereço de email: <strong>{email}</strong>
                </p>
                <div className="bg-orange-50 p-4 rounded-2xl mb-8">
                  <p className="text-xs text-orange-700 font-bold">
                    Verifique sua caixa de entrada e spam. O link expira em 24 horas.
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="w-full h-14 bg-orange-500 text-white rounded-2xl font-black text-sm hover:bg-orange-600 transition-all shadow-lg shadow-orange-100"
                >
                  Entendi, vou verificar!
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
