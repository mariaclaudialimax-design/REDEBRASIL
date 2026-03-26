import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LogIn, MessageCircle, TrendingUp, ShoppingBag, 
  User, Flame, Users, Settings, Bookmark, 
  MessageSquare, Sun, ThumbsUp, Store, 
  HelpCircle, FileText, Shield, LogOut,
  Mail, Apple, Chrome, ChevronDown, ShieldCheck
} from 'lucide-react';
import { AuthModal } from './AuthModal';
import { trackWhatsAppClick } from '@/src/lib/tracking';
import { BannerRenderer } from './BannerRenderer';

export function Sidebar() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  useEffect(() => {
    // Check session immediately
    const checkUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        setUser(user);
      } finally {
        setLoading(false);
      }
    };

    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setIsUserMenuOpen(false);
  };

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const redirectUri = `${window.location.origin}/api/auth/callback`;
    const scope = 'openid profile email';
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}`;
    window.location.href = authUrl;
  };

  const MenuLink = ({ icon, label, badge, to, onClick }: { icon: React.ReactNode, label: string, badge?: string, to?: string, onClick?: () => void }) => {
    const content = (
      <div className="flex items-center justify-between px-6 py-2.5 hover:bg-gray-50 transition-colors group w-full text-left">
        <div className="flex items-center gap-4">
          {icon}
          <span className="text-sm font-bold text-gray-700 group-hover:text-gray-900">{label}</span>
        </div>
        {badge && (
          <span className="bg-orange-500 text-[8px] font-black text-white px-1.5 py-0.5 rounded-md">
            {badge}
          </span>
        )}
      </div>
    );

    if (to) {
      return <Link to={to} onClick={onClick} className="block">{content}</Link>;
    }

    return <button onClick={onClick} className="block w-full">{content}</button>;
  };

  return (
    <aside className="hidden lg:flex flex-col gap-6 w-80 shrink-0">
      {/* Auth Section with Loading Guard */}
      {loading ? (
        <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 h-[300px] animate-pulse flex flex-col gap-4">
           <div className="w-full h-8 bg-gray-100 rounded-lg" />
           <div className="w-full h-16 bg-gray-100 rounded-2xl" />
           <div className="w-full h-16 bg-gray-100 rounded-2xl" />
        </div>
      ) : !user ? (
        <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 text-center">
          <h3 className="font-bold text-gray-900 mb-8 leading-tight">
            Libere o seu acesso gratuito e <br /> ilimitado às melhores promoções
          </h3>
          
          <button 
            onClick={() => setIsAuthModalOpen(true)}
            className="w-full h-16 border-2 border-gray-100 rounded-3xl flex items-center justify-center gap-3 font-bold text-gray-700 hover:border-primary/30 hover:bg-gray-50 transition-all mb-4"
          >
            <Mail size={20} className="text-gray-600" />
            Continuar com E-mail
          </button>

          <button 
            onClick={handleGoogleLogin}
            className="w-full h-16 border-2 border-gray-100 rounded-3xl flex items-center justify-center gap-3 font-bold text-gray-700 hover:border-primary/30 hover:bg-gray-50 transition-all mb-8"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="20px" height="20px">
              <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
              <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
              <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/>
              <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
            </svg>
            Fazer Login com o Google
          </button>

          <p className="text-[11px] text-gray-400 font-medium">
            Ao continuar, você concorda com os <br />
            <a href="/termos-de-uso" className="underline">Termos de uso</a> e <a href="/politica-de-privacidade" className="underline">Política de privacidade</a>
          </p>
        </div>
      ) : (
        <div className="relative">
          <button 
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="w-full bg-white rounded-3xl p-4 shadow-sm border border-gray-100 flex items-center justify-between hover:border-primary transition-all"
          >
            <div className="flex items-center gap-3">
              <img 
                src={user.user_metadata.avatar_url || `https://ui-avatars.com/api/?name=${user.email}&background=f97316&color=fff`} 
                className="w-10 h-10 rounded-full border-2 border-primary"
                alt="Avatar"
              />
              <div className="text-left">
                <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Olá,</p>
                <p className="font-bold text-gray-900 truncate w-32">
                  {user.user_metadata?.full_name?.split(' ')[0] || user.email.split('@')[0]}
                </p>
              </div>
            </div>
            <ChevronDown size={20} className={`text-gray-400 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {isUserMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute top-full left-0 right-0 mt-4 bg-white rounded-[2rem] shadow-2xl border border-gray-100 overflow-hidden z-50 py-4"
              >
                <div className="px-6 py-2">
                  <p className="text-orange-500 font-bold text-sm">
                    {user.user_metadata?.full_name || user.email.split('@')[0]}
                  </p>
                </div>

                <div className="mt-4 space-y-1">
                  <MenuLink icon={<User size={18} className="text-orange-500" />} label="Meu perfil" to="/perfil" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<Flame size={18} className="text-orange-600" />} label="Missão Foguinho" badge="NOVO!" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<Users size={18} className="text-orange-500" />} label="Indique um amigo" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="h-px bg-gray-100 my-2 mx-6" />
                  <MenuLink icon={<Settings size={18} className="text-gray-400" />} label="Configurações" to="/perfil" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<Bookmark size={18} className="text-orange-500" />} label="Promoções salvas" to="/perfil" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<MessageSquare size={18} className="text-orange-500" />} label="Fale com a Rede Brasil Ofertas" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<Sun size={18} className="text-orange-500" />} label="Temas" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<ThumbsUp size={18} className="text-orange-500" />} label="Deixe seu feedback!" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="h-px bg-gray-100 my-2 mx-6" />
                  <MenuLink icon={<Store size={18} className="text-orange-600" />} label="Lojas" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="px-8 grid grid-cols-2 gap-y-2 py-2">
                    {['Amazon', 'Mercado Livre', 'AliExpress', 'Magalu', 'Samsung', 'Renner'].map(s => (
                      <span key={s} className="text-xs text-gray-500 hover:text-gray-900 cursor-pointer">{s}</span>
                    ))}
                  </div>
                  <div className="h-px bg-gray-100 my-2 mx-6" />
                  <MenuLink icon={<HelpCircle size={18} className="text-gray-400" />} label="Central de Ajuda" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<FileText size={18} className="text-gray-400" />} label="Termos de serviço" onClick={() => setIsUserMenuOpen(false)} />
                  <MenuLink icon={<Shield size={18} className="text-gray-400" />} label="Privacidade" onClick={() => setIsUserMenuOpen(false)} />
                  <button 
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-4 px-6 py-3 text-orange-600 hover:bg-orange-50 font-bold text-sm transition-colors"
                  >
                    <LogOut size={18} />
                    Sair
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      {/* WhatsApp Group Card */}
      <div className="bg-emerald-500 rounded-3xl p-6 text-white shadow-lg shadow-emerald-100 relative overflow-hidden group">
        <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform">
          <MessageCircle size={120} />
        </div>
        <h3 className="font-black text-xl mb-2 relative z-10">Ofertas no WhatsApp! 🔥</h3>
        <p className="text-sm text-emerald-50 mb-6 relative z-10 opacity-90">Receba as promos mais insanas direto no seu celular antes que acabem.</p>
        <a
          href="https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq"
          target="_blank"
          rel="noopener noreferrer"
          onClick={trackWhatsAppClick}
          className="block w-full bg-white text-emerald-600 py-3 rounded-2xl font-bold text-center hover:bg-emerald-50 transition-all relative z-10"
        >
          Entrar no Grupo
        </a>
      </div>

      {/* Featured Stores */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-6">
          <TrendingUp size={18} className="text-primary-dark" />
          <h3 className="font-bold text-gray-900 uppercase text-xs tracking-widest">Lojas em Destaque</h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {['Shopee', 'Amazon', 'Mercado Livre', 'Magalu', 'AliExpress', 'Samsung'].map((store) => (
            store === 'Shopee' ? (
              <a
                key={store}
                href="https://s.shopee.com.br/gLa1b3MT0"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 bg-slate-100/50 rounded-xl text-[10px] font-black text-gray-700 hover:bg-primary/20 hover:text-primary-dark transition-all border border-transparent hover:border-primary/30 text-center"
              >
                {store}
              </a>
            ) : store === 'Amazon' ? (
              <a
                key={store}
                href="https://amzn.to/4stGWex"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 bg-slate-100/50 rounded-xl text-[10px] font-black text-gray-700 hover:bg-primary/20 hover:text-primary-dark transition-all border border-transparent hover:border-primary/30 text-center"
              >
                {store}
              </a>
            ) : (
              <button
                key={store}
                className="px-3 py-2 bg-gray-50 rounded-xl text-[10px] font-bold text-gray-600 hover:bg-primary/10 hover:text-primary-dark transition-all border border-transparent hover:border-primary/20"
              >
                {store}
              </button>
            )
          ))}
        </div>
      </div>

      {/* Stats/Community */}
      <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-8 h-8 bg-yellow-50 rounded-lg flex items-center justify-center">
            <ShoppingBag size={16} className="text-[#FFC107]" />
          </div>
          <h3 className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">Comunidade</h3>
        </div>
        <div className="space-y-5">
          <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-transparent hover:border-yellow-100 transition-colors">
            <span className="text-xs font-bold text-slate-500">Ofertas hoje</span>
            <span className="font-black text-sm text-[#FFC107]">+124</span>
          </div>
          <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-transparent hover:border-yellow-100 transition-colors">
            <span className="text-xs font-bold text-slate-500">Membros</span>
            <span className="font-black text-sm text-[#FFC107]">2.4K</span>
          </div>
        </div>
      </div>

      {/* Sidebar Banners */}
      <div className="space-y-4">
        <BannerRenderer position="sidebar" className="aspect-square rounded-[2rem]" index={0} />
        <BannerRenderer position="sidebar" className="aspect-video rounded-3xl" index={1} />
      </div>

    </aside>
  );
}
