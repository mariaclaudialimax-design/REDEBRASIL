import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { 
  ShoppingBag, Search, Menu, X, ChevronRight, 
  User, Home, Ticket, MessageCircle, Send, ShieldCheck, LogOut,
  Bookmark, ThumbsUp, TrendingUp, ExternalLink
} from 'lucide-react';
import { trackWhatsAppClick } from '@/src/lib/tracking';
import { AuthModal } from './AuthModal';

import { motion, AnimatePresence } from 'motion/react';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
}

export function Navbar({ onSearch, onPlatformSelect, selectedPlatform }: NavbarProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function fetchProducts() {
      const { data } = await supabase.from('products').select('platform');
      if (data) setProducts(data as Product[]);
    }
    fetchProducts();
  }, []);

  const availablePlatforms = useMemo(() => {
    const platforms = new Set(products.map(p => p.platform));
    return Array.from(platforms).sort();
  }, [products]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    if (onSearch) onSearch(query);
  };

  const handlePlatformClick = (platform: string | null) => {
    if (location.pathname !== '/') {
      navigate('/', { state: { platform } });
    } else if (onPlatformSelect) {
      onPlatformSelect(platform);
    }
    setIsMenuOpen(false);
  };

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const redirectUri = `${window.location.origin}/api/auth/callback`;
    const scope = 'openid profile email';
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}`;
    window.location.href = authUrl;
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setIsMenuOpen(false);
    navigate('/');
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <Link to="/" onClick={() => handlePlatformClick(null)} className="flex items-center gap-2">
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-yellow-100">
              <ShoppingBag className="text-gray-900" size={24} />
            </div>
            <span className="text-xl font-black text-gray-900 tracking-tighter uppercase">REDEBRASIL<span className="text-primary-dark">OFERTAS</span></span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-8">
            <button 
              onClick={() => handlePlatformClick(null)}
              className={`font-bold transition-colors ${!selectedPlatform && location.pathname === '/' ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
            >
              Início
            </button>
            <Link 
              to="/cupons"
              className={`font-bold transition-colors ${location.pathname === '/cupons' ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
            >
              Cupons
            </Link>
            {availablePlatforms.map(platform => (
              platform === 'Shopee' ? (
                <a
                  key={platform}
                  href="https://s.shopee.com.br/gLa1b3MT0"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-gray-500 hover:text-[#ee4d2d] transition-colors flex items-center gap-1"
                >
                  {platform}
                </a>
              ) : (
                <button
                  key={platform}
                  onClick={() => handlePlatformClick(platform)}
                  className={`font-bold transition-colors ${selectedPlatform === platform ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  {platform}
                </button>
              )
            ))}
          </nav>

          <div className="flex items-center gap-4">
            <div className="relative hidden lg:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Buscar ofertas..."
                value={searchQuery}
                onChange={handleSearch}
                className="pl-10 pr-4 py-2 bg-gray-100 border-none rounded-full text-sm focus:ring-2 focus:ring-primary outline-none w-64 transition-all"
              />
            </div>
            
            <div className="hidden md:flex items-center gap-2">
              {loading ? (
                 <div className="w-24 h-10 bg-gray-100 rounded-xl animate-pulse" />
              ) : user ? (
                 <button 
                   onClick={handleLogout}
                   className="p-2.5 bg-gray-50 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-gray-100"
                   title="Sair"
                 >
                   <LogOut size={20} />
                 </button>
              ) : (
                <button 
                  onClick={handleGoogleLogin}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white border-2 border-gray-100 text-gray-700 hover:border-primary/30 hover:bg-gray-50 rounded-xl font-bold text-xs transition-all shadow-sm group"
                >
                  <div className="w-5 h-5 flex items-center justify-center grayscale group-hover:grayscale-0 transition-all">
                    <svg width="16" height="16" viewBox="0 0 24 24">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  </div>
                  Entrar
                </button>
              )}
            </div>
            
            <button 
              onClick={() => setIsMenuOpen(true)}
              className="md:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Menu size={24} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[60]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-[85%] max-w-sm bg-white z-[70] shadow-2xl overflow-y-auto flex flex-col"
            >
              {/* User Profile Header */}
              <div className="bg-slate-900 p-8 text-white relative overflow-hidden shrink-0">
                 <div className="absolute right-0 top-0 w-32 h-32 bg-primary/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
                 <div className="flex justify-between items-start mb-6 relative z-10">
                    <div className="flex items-center gap-3">
                       <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center border border-white/10">
                          <User size={24} className="text-primary" />
                       </div>
                       <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Bem-vindo(a)</p>
                          <h4 className="text-lg font-black tracking-tight">
                            {user ? (user.user_metadata?.full_name?.split(' ')[0] || user.email.split('@')[0]) : 'Visitante'}
                          </h4>
                       </div>
                    </div>
                    <button onClick={() => setIsMenuOpen(false)} className="p-2 bg-white/5 hover:bg-white/10 rounded-xl transition-all">
                      <X size={20} />
                    </button>
                 </div>
                 {loading ? (
                   <div className="w-full h-12 bg-white/10 rounded-xl animate-pulse" />
                 ) : user ? (
                   <button 
                     onClick={handleLogout}
                     className="w-full bg-white/10 hover:bg-red-500/20 text-white py-3 rounded-xl font-black text-[10px] uppercase tracking-widest relative z-10 transition-all border border-white/10 mt-2"
                   >
                     Sair da Conta
                   </button>
                  ) : (
                    <div className="space-y-2 mt-2">
                      <button 
                        onClick={handleGoogleLogin}
                        className="w-full bg-primary text-gray-900 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest relative z-10 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                      >
                         <svg width="16" height="16" viewBox="0 0 24 24">
                           <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#000000"/>
                         </svg>
                         Entrar com Google
                      </button>
                      <button 
                        onClick={() => { setIsAuthModalOpen(true); setIsMenuOpen(false); }}
                        className="w-full bg-white/10 text-white/80 py-3 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-white/20 transition-all border border-white/10 flex items-center justify-center gap-2"
                      >
                         <User size={14} />
                         Entrar com E-mail
                      </button>
                    </div>
                  )}
              </div>

              <div className="p-6 space-y-8 flex-grow">
                {/* Search Section */}
                <div className="relative group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary transition-colors" size={18} />
                  <input
                    type="text"
                    placeholder="Buscar ofertas imperdíveis..."
                    value={searchQuery}
                    onChange={handleSearch}
                    className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-transparent focus:border-primary/20 focus:bg-white rounded-2xl text-sm font-medium outline-none transition-all"
                  />
                </div>

                {/* Navigation Section */}
                <div className="space-y-3">
                   <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] px-2 mb-4">Navegação Principal</h5>
                   <button
                     onClick={() => handlePlatformClick(null)}
                     className={`w-full flex items-center gap-4 p-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${!selectedPlatform && location.pathname === '/' ? 'bg-primary text-gray-900 shadow-lg shadow-yellow-100' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
                   >
                     <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm">
                        <Home size={16} />
                     </div>
                     Início
                   </button>
                   <Link
                     to="/cupons"
                     onClick={() => setIsMenuOpen(false)}
                     className={`w-full flex items-center gap-4 p-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${location.pathname === '/cupons' ? 'bg-primary text-gray-900 shadow-lg shadow-yellow-100' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
                   >
                      <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm">
                        <Ticket size={16} />
                     </div>
                     Cupons <span className="ml-auto bg-emerald-500 text-white text-[8px] px-1.5 py-0.5 rounded-full">NOVO</span>
                   </Link>
                </div>

                {/* Lojas Section */}
                <div className="space-y-3">
                   <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] px-2 mb-4">Lojas Parceiras</h5>
                   <div className="grid grid-cols-1 gap-2">
                      {availablePlatforms.map(platform => (
                        platform === 'Shopee' ? (
                          <a
                            key={platform}
                            href="https://s.shopee.com.br/gLa1b3MT0"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center justify-between p-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all bg-orange-50/50 text-orange-600 border border-orange-100 hover:bg-orange-100"
                          >
                            <div className="flex items-center gap-3">
                               <div className="w-6 h-6 rounded bg-white flex items-center justify-center text-[10px] shadow-sm font-black text-orange-500">
                                  S
                               </div>
                               {platform}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[8px] font-bold opacity-60">IR PARA LOJA</span>
                              <ExternalLink size={14} className="opacity-40" />
                            </div>
                          </a>
                        ) : (
                          <button
                            key={platform}
                            onClick={() => handlePlatformClick(platform)}
                            className={`group flex items-center justify-between p-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${selectedPlatform === platform ? 'bg-slate-900 text-white shadow-xl' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
                          >
                            <div className="flex items-center gap-3">
                               <div className="w-6 h-6 rounded bg-white/20 flex items-center justify-center text-[8px]">
                                  {platform.charAt(0)}
                               </div>
                               {platform}
                            </div>
                            <ChevronRight size={14} className="opacity-40 group-hover:translate-x-1 transition-transform" />
                          </button>
                        )
                      ))}
                   </div>
                </div>

                {/* Community Section */}
                <div className="space-y-3">
                   <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] px-2 mb-4">Comunidades VIP</h5>
                   <div className="grid grid-cols-2 gap-3">
                      <a 
                        href="https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq" 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        onClick={trackWhatsAppClick}
                        className="flex flex-col items-center justify-center p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-emerald-600 gap-2 hover:bg-emerald-500 hover:text-white transition-all group"
                      >
                         <MessageCircle size={24} className="group-hover:scale-110 transition-transform" />
                         <span className="text-[9px] font-black uppercase tracking-tighter">WhatsApp</span>
                      </a>
                      <a href="#" className="flex flex-col items-center justify-center p-4 bg-sky-50 rounded-2xl border border-sky-100 text-sky-600 gap-2 hover:bg-sky-500 hover:text-white transition-all group">
                         <Send size={24} className="group-hover:scale-110 transition-transform" />
                         <span className="text-[9px] font-black uppercase tracking-tighter">Telegram</span>
                      </a>
                   </div>
                </div>

                {/* User Specific Section */}
                {user && (
                  <div className="space-y-4 mb-6">
                     <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] px-2">Sua Experiência</h5>
                     <div className="grid grid-cols-1 gap-2">
                        <Link to="/perfil" onClick={() => setIsMenuOpen(false)} className="flex items-center gap-4 p-4 bg-gray-100/50 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-600 hover:bg-white hover:shadow-sm transition-all border border-transparent hover:border-gray-100 group">
                           <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm group-hover:text-primary transition-colors">
                             <User size={16} />
                           </div>
                           Meu Perfil
                        </Link>
                        <Link 
                          to="/perfil" 
                          state={{ tab: 'saved' }}
                          onClick={() => setIsMenuOpen(false)} 
                          className="flex items-center gap-4 p-4 bg-gray-100/50 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-600 hover:bg-white hover:shadow-sm transition-all border border-transparent hover:border-gray-100 group"
                        >
                           <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm group-hover:text-primary transition-colors">
                             <Bookmark size={16} />
                           </div>
                           Meus Salvos
                        </Link>
                     </div>
                  </div>
                )}
              </div>

              {/* Admin Quick Action */}
              {user?.role === 'admin' && (
                <div className="p-6 pt-0 shrink-0 border-t border-gray-100">
                   <Link 
                     to="/admin" 
                     onClick={() => setIsMenuOpen(false)}
                     className="w-full flex items-center justify-center gap-2 p-4 bg-slate-100 text-slate-900 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-slate-200"
                   >
                      <ShieldCheck size={16} /> Painel Administrativo
                   </Link>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
}
