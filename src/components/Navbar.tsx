import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { auth } from '@/src/lib/auth';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';
import {
  Bell,
  Menu,
  X,
  ChevronDown,
  User,
  MessageCircle,
  LogOut,
  Bookmark,
  Heart,
  Search,
  LayoutGrid,
  Tag,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthModal } from '@/src/components/AuthModal';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
  searchQuery?: string;
}

export function Navbar({ onSearch, searchQuery = '' }: NavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(searchValue.trim());
      if (location.pathname !== '/') navigate('/');
      setIsSearchOpen(false);
    }
  };

  useEffect(() => {
    setSearchValue(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    auth.getUser().then(({ data: { user } }) => setUser(user));
    const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-8 h-16 md:h-20 flex items-center justify-between gap-4 md:gap-8">
        
        {/* LOGO AREA */}
        <Link to="/" className="flex items-center shrink-0">
          <div className="flex items-center gap-1">
            <span className="text-xl md:text-2xl font-black tracking-tighter text-gray-900">
              Rede<span className="text-blue-600">Brasil</span>
            </span>
            <div className="hidden md:block w-1.5 h-1.5 bg-orange-500 rounded-full mt-1"></div>
          </div>
        </Link>

        {/* SEARCH BAR (PELANDO STYLE) */}
        <div className="hidden lg:flex items-center flex-1 max-w-2xl">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <input
              type="text"
              placeholder="Encontre ofertas, cupons e marcas..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              className="w-full h-11 pl-12 pr-6 bg-gray-50 border border-transparent rounded-full text-sm font-medium focus:outline-none focus:border-blue-200 focus:bg-white focus:ring-4 focus:ring-blue-50 transition-all"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          </form>
        </div>

        {/* NAVIGATION LINKS */}
        <nav className="hidden lg:flex items-center gap-2">
          <button 
            onClick={() => setIsCategoriesOpen(!isCategoriesOpen)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all ${isCategoriesOpen ? 'bg-blue-50 text-blue-600' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <LayoutGrid size={18} />
            Categorias
            <ChevronDown size={14} className={`transition-transform duration-200 ${isCategoriesOpen ? 'rotate-180' : ''}`} />
          </button>
          <Link to="/cupons" className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all">
            <Tag size={18} className="text-emerald-500" />
            Cupons
          </Link>
        </nav>

        {/* ACTIONS */}
        <div className="flex items-center gap-2 md:gap-4">
          <button 
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className="lg:hidden w-10 h-10 flex items-center justify-center text-gray-600 rounded-full hover:bg-gray-50"
          >
            <Search size={20} />
          </button>

          <button className="hidden sm:flex w-10 h-10 items-center justify-center text-gray-500 hover:bg-gray-50 rounded-full transition-all">
            <Bell size={20} />
          </button>

          <button 
            onClick={() => setIsMenuOpen(true)}
            className="flex items-center gap-2 p-1 pr-3 rounded-full border border-gray-100 hover:border-gray-200 hover:bg-gray-50 transition-all"
          >
            <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center overflow-hidden border border-white">
              {user?.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <User size={16} className="text-gray-400" />
              )}
            </div>
            <Menu size={20} className="text-gray-600" />
          </button>
        </div>
      </div>

      {/* MOBILE SEARCH (DROPDOWN) */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="lg:hidden bg-white border-t border-gray-50 overflow-hidden"
          >
            <form onSubmit={handleSearchSubmit} className="p-4">
              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  placeholder="Busque por marcas ou produtos..."
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  className="w-full h-12 pl-12 pr-6 bg-gray-50 rounded-full text-sm font-medium focus:outline-none"
                />
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CATEGORIES GRID */}
      <AnimatePresence>
        {isCategoriesOpen && (
          <>
            <div className="fixed inset-0 z-[55] bg-black/5 backdrop-blur-sm" onClick={() => setIsCategoriesOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-0 right-0 top-full z-[60] bg-white border-b border-gray-100 shadow-xl p-8 rounded-b-3xl"
            >
              <div className="max-w-[1440px] mx-auto">
                <h3 className="text-xs font-black uppercase tracking-widest text-gray-400 mb-6">Navegue por Categoria</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        navigate(`/categoria/${getCategorySlug(cat)}`);
                        setIsCategoriesOpen(false);
                      }}
                      className="text-left p-4 rounded-2xl border border-gray-50 hover:border-blue-100 hover:bg-blue-50 transition-all group"
                    >
                      <span className="text-sm font-bold text-gray-700 group-hover:text-blue-600">{cat}</span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* USER SIDE MENU */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              className="fixed right-0 top-0 h-full w-full max-w-[340px] bg-white z-[110] shadow-2xl flex flex-col rounded-l-[32px] overflow-hidden will-change-transform"
            >
              <div className="p-8 border-b border-gray-50 flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-gray-900">Sua Conta</h2>
                <button onClick={() => setIsMenuOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-50 transition-colors"><X size={24} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 space-y-8">
                {/* PROFILE CARD */}
                <div className="bg-gray-50 rounded-[24px] p-6 text-center">
                  <div className="w-16 h-16 bg-white rounded-full mx-auto mb-4 flex items-center justify-center border border-gray-100 shadow-sm overflow-hidden">
                    {user?.user_metadata?.avatar_url ? (
                      <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <User size={32} className="text-gray-300" />
                    )}
                  </div>
                  <div className="text-sm font-bold text-gray-900 mb-1">{user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Visitante'}</div>
                  {user ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[9px] font-black uppercase tracking-wider mb-6 border border-blue-100">
                      <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />
                      Membro VIP Elite
                    </div>
                  ) : (
                    <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-6">Membro da Comunidade</div>
                  )}
                  
                  {!user ? (
                    <button 
                      onClick={() => { setIsMenuOpen(false); setIsAuthModalOpen(true); }}
                      className="w-full h-11 bg-blue-600 text-white rounded-full text-xs font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-500/20"
                    >
                      Acessar ou Criar Conta
                    </button>
                  ) : (
                    <button 
                      onClick={async () => { await auth.signOut(); setIsMenuOpen(false); navigate('/'); }}
                      className="flex items-center justify-center gap-2 w-full text-xs font-bold text-red-500 hover:text-red-600 transition-colors"
                    >
                      <LogOut size={14} /> Sair da conta
                    </button>
                  )}
                </div>

                {/* MENU LINKS (EXCLUSIVE TO LOGGED USERS) */}
                {user && (
                  <div className="space-y-2">
                    <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4">Área do Membro VIP</h3>
                    <button onClick={() => { setIsMenuOpen(false); navigate('/cupons'); }} className="flex items-center gap-4 w-full p-4 rounded-2xl hover:bg-gray-50 transition-colors text-gray-700 font-bold text-sm">
                      <Bookmark size={20} className="text-blue-500" /> Meus Cupons
                    </button>
                    <button onClick={() => { setIsMenuOpen(false); navigate('/favoritos'); }} className="flex items-center gap-4 w-full p-4 rounded-2xl hover:bg-gray-50 transition-colors text-gray-700 font-bold text-sm">
                      <Heart size={20} className="text-red-500" /> Meus Favoritos
                    </button>
                    <button onClick={() => { setIsMenuOpen(false); void openWhatsappGroupDirect(); }} className="flex items-center gap-4 w-full p-4 rounded-2xl hover:bg-gray-50 transition-colors text-gray-700 font-bold text-sm">
                      <MessageCircle size={20} className="text-emerald-500" /> Grupo do WhatsApp VIP
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </header>
  );
}
