import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { 
  ShoppingBag, Bell, Menu, X, ChevronRight, 
  User, Home, Ticket, MessageCircle, LogOut,
  Bookmark, ShieldCheck, Settings, Heart, Zap, Store
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
}

const MenuLink = ({ icon, label, badge, onClick, variant = 'default' }: { 
  icon: React.ReactNode, 
  label: string, 
  badge?: string, 
  onClick?: () => void,
  variant?: 'default' | 'danger' | 'highlight'
}) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all active:scale-[0.98] group
      ${variant === 'danger' ? 'hover:bg-red-50' : 'hover:bg-yellow-50/50'}`}
  >
    <div className="flex items-center gap-4">
      <div className={`p-2.5 rounded-xl transition-colors
        ${variant === 'danger' ? 'bg-red-50 text-red-500' : 'bg-gray-50 text-slate-400 group-hover:bg-yellow-100 group-hover:text-amber-600'}`}>
        {icon}
      </div>
      <div className="flex flex-col items-start">
        <span className={`text-sm font-bold tracking-tight ${variant === 'danger' ? 'text-red-600' : 'text-slate-700'}`}>
          {label}
        </span>
      </div>
    </div>
    <div className="flex items-center gap-2">
       {badge && (
         <span className="text-[10px] font-black text-amber-600 bg-yellow-50 px-2.5 py-1 rounded-lg border border-yellow-100 uppercase">
           {badge}
         </span>
       )}
       <ChevronRight size={16} className="text-gray-300 group-hover:text-amber-300" />
    </div>
  </button>
);

export function Navbar({ onSearch, onPlatformSelect, selectedPlatform }: NavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handlePlatformClick = (platform: string | null) => {
    if (location.pathname !== '/') {
      navigate('/', { state: { platform } });
    } else if (onPlatformSelect) {
      onPlatformSelect(platform);
    }
    setIsMenuOpen(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white backdrop-blur-xl border-b border-gray-200 shadow-[0_4px_15px_-3px_rgba(0,0,0,0.05)] font-['Outfit']">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 h-18 flex items-center justify-between">
          
          <Link to="/" onClick={() => handlePlatformClick(null)} className="flex items-center gap-3 group">
            <div className="w-10 h-10 bg-[#FFC107] rounded-xl flex items-center justify-center shadow-lg shadow-yellow-500/20 group-hover:scale-105 transition-transform">
              <ShoppingBag className="text-white" size={20} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col justify-center pt-0.5">
               <span className="text-lg font-black text-slate-800 tracking-tight uppercase leading-none">Rede Brasil</span>
               <span className="text-[10px] font-bold text-slate-400 tracking-[0.45em] uppercase mt-1 leading-none ml-0.5">Ofertas</span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
             <button className="relative w-10 h-10 flex items-center justify-center rounded-full border border-gray-100 text-slate-600 hover:bg-gray-50 transition-colors">
                <Bell size={20} />
                <span className="absolute top-2 right-2 w-2 h-2 bg-[#FFCC00] rounded-full border-2 border-white" />
             </button>
             <button 
               onClick={() => setIsMenuOpen(true)}
               className="flex items-center gap-2 p-1 pl-3 rounded-full border border-gray-100 hover:border-yellow-400 transition-all bg-white shadow-sm"
             >
                <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center overflow-hidden border border-gray-100">
                   {user?.user_metadata?.avatar_url ? (
                     <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                   ) : (
                     <User size={18} className="text-white" />
                   )}
                </div>
                <Menu size={20} className="mr-2 text-slate-600" />
             </button>
          </div>
        </div>

      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 h-screen w-full max-w-[340px] bg-white z-[70] shadow-2xl flex flex-col"
            >
              <div className="p-6 border-b border-gray-50 flex items-center justify-between">
                 <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Menu de Navegação</span>
                 <button onClick={() => setIsMenuOpen(false)} className="p-2 hover:bg-gray-50 rounded-xl transition-colors">
                    <X size={24} className="text-slate-400" />
                 </button>
              </div>

              <div className="flex-grow overflow-y-auto no-scrollbar p-4 space-y-6">
                 
                 {/* User Section (SaaS Style) */}
                 <div className="bg-slate-50 rounded-[28px] p-5 border border-slate-100">
                    <div className="flex items-center gap-4 mb-4">
                       <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm">
                          {user?.user_metadata?.avatar_url ? (
                            <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                          ) : (
                            <User size={24} className="text-slate-300" />
                          )}
                       </div>
                       <div className="flex flex-col">
                          <span className="text-sm font-black text-slate-800 truncate max-w-[140px]">
                             {user?.user_metadata?.full_name || user?.email || 'Visitante'}
                          </span>
                          <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest">Membro Especial</span>
                       </div>
                    </div>
                    {!user && (
                       <button 
                         onClick={() => navigate('/login')}
                         className="w-full bg-white border border-slate-200 py-2.5 rounded-xl text-xs font-black text-amber-600 hover:bg-yellow-50 transition-all shadow-sm"
                       >
                         Entrar na conta
                       </button>
                    )}
                 </div>

                 {/* Navigation Links */}
                 <div className="space-y-1">
                    <span className="px-4 text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-2 block">Menu Principal</span>
                    <MenuLink icon={<Home size={20} />} label="Início" onClick={() => handlePlatformClick(null)} />
                    <MenuLink icon={<Heart size={20} />} label="Minhas Curtidas" badge="12" onClick={() => navigate('/favoritos')} />
                    <MenuLink icon={<Bookmark size={20} />} label="Salvas" onClick={() => navigate('/salvos')} />
                 </div>

                 <div className="space-y-1 pt-4 border-t border-gray-50">
                    <span className="px-4 text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-2 block">Lojas Oficiais</span>
                    <div className="grid grid-cols-2 gap-2 px-2">
                       <button onClick={() => handlePlatformClick('Shopee')} className="flex items-center gap-2 p-3 bg-gray-50 rounded-2xl hover:bg-yellow-50 transition-all border border-transparent hover:border-yellow-200">
                          <Store size={16} className="text-amber-500" />
                          <span className="text-xs font-bold text-slate-600">Shopee</span>
                       </button>
                       <button onClick={() => handlePlatformClick('Amazon')} className="flex items-center gap-2 p-3 bg-gray-50 rounded-2xl hover:bg-yellow-50 transition-all border border-transparent hover:border-yellow-200">
                          <Store size={16} className="text-amber-500" />
                          <span className="text-xs font-bold text-slate-600">Amazon</span>
                       </button>
                    </div>
                 </div>

                 <div className="space-y-1 pt-4 border-t border-gray-50">
                    <span className="px-4 text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-2 block">Comunidade</span>
                    <MenuLink icon={<MessageCircle size={20} />} label="Grupo WhatsApp" badge="VIP" onClick={() => window.open('https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq', '_blank')} />
                    <MenuLink icon={<ShieldCheck size={20} />} label="Segurança" onClick={() => navigate('/politica')} />
                 </div>
              </div>

              {/* Bottom Footer Area */}
              <div className="p-6 border-t border-gray-50 bg-slate-50/50">
                 {user ? (
                    <MenuLink icon={<LogOut size={20} />} label="Sair da conta" variant="danger" onClick={handleLogout} />
                 ) : (
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 px-2 uppercase tracking-widest">
                       <span>Versão 2.4.0</span>
                       <span className="flex items-center gap-1"><ShieldCheck size={12} /> 100% Verificado</span>
                    </div>
                 )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
