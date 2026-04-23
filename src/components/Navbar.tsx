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
    <header className="sticky top-0 z-50 w-full bg-white border-b border-slate-100">
      <div className="max-w-[1280px] mx-auto px-4 md:px-8 h-16 md:h-20 flex items-center justify-between gap-4 md:gap-8">
        
        {/* LOGO AREA */}
        <Link to="/" className="flex items-center shrink-0 group">
          <div className="flex items-center gap-2">
            <span className="text-xl md:text-2xl font-black tracking-tight text-slate-900 group-hover:text-indigo-600 transition-colors">
              REDE<span className="text-slate-400 group-hover:text-indigo-400">BRASIL</span>
            </span>
          </div>
        </Link>

        {/* SEARCH BAR (Professional Style) */}
        <div className="hidden lg:flex items-center flex-1 max-w-xl">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <input
              type="text"
              placeholder="Pesquisar ofertas e cupons..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              className="w-full h-10 pl-11 pr-4 bg-slate-50 border border-slate-100 rounded-md text-sm font-medium focus:outline-none focus:border-slate-300 focus:bg-white transition-all placeholder:text-slate-400"
            />
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          </form>
        </div>

        {/* NAVIGATION LINKS */}
        <nav className="hidden lg:flex items-center gap-1">
          <button 
            onClick={() => setIsCategoriesOpen(!isCategoriesOpen)}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-all ${isCategoriesOpen ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-500 hover:bg-slate-50 hover:text-indigo-600'}`}
          >
            <LayoutGrid size={16} />
            Categorias
            <ChevronDown size={12} className={`transition-transform duration-200 ${isCategoriesOpen ? 'rotate-180' : ''}`} />
          </button>
          <Link to="/cupons" className="flex items-center gap-2 px-4 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 transition-all">
            <Tag size={16} />
            Cupons
          </Link>
        </nav>

        {/* ACTIONS */}
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className="lg:hidden w-10 h-10 flex items-center justify-center text-slate-500 rounded-md hover:bg-slate-50"
          >
            <Search size={20} />
          </button>

          <button className="hidden sm:flex w-10 h-10 items-center justify-center text-slate-400 hover:bg-slate-50 rounded-md transition-all">
            <Bell size={20} />
          </button>

          <button 
            onClick={() => setIsMenuOpen(true)}
            className="flex items-center gap-3 p-1 pl-1 rounded-md border border-slate-100 hover:border-slate-200 transition-all"
          >
            <div className="w-8 h-8 bg-slate-100 rounded flex items-center justify-center overflow-hidden border border-white">
              {user?.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <User size={16} className="text-slate-400" />
              )}
            </div>
            <Menu size={18} className="text-slate-900 mr-2" />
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
            className="lg:hidden bg-white border-t border-slate-50 overflow-hidden"
          >
            <form onSubmit={handleSearchSubmit} className="p-4">
              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  placeholder="Pesquisar..."
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  className="w-full h-11 pl-11 pr-4 bg-slate-50 rounded-md text-sm font-medium focus:outline-none"
                />
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CATEGORIES GRID */}
      <AnimatePresence>
        {isCategoriesOpen && (
          <>
            <div className="fixed inset-0 z-[55] bg-slate-900/10 backdrop-blur-sm" onClick={() => setIsCategoriesOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-0 right-0 top-full z-[60] bg-white border-b border-slate-100 shadow-xl p-8 rounded-b-xl"
            >
              <div className="max-w-[1280px] mx-auto">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-6">Explorar por Categoria</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        navigate(`/categoria/${getCategorySlug(cat)}`);
                        setIsCategoriesOpen(false);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-50 hover:border-slate-200 hover:bg-slate-50 transition-all group"
                    >
                      <span className="text-[13px] font-bold text-slate-600 group-hover:text-slate-900">{cat}</span>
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
              className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              className="fixed right-0 top-0 h-full w-full max-w-[320px] bg-white z-[110] shadow-2xl flex flex-col overflow-hidden will-change-transform"
            >
              <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Sua Conta</h2>
                <button onClick={() => setIsMenuOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-md hover:bg-slate-50 transition-colors"><X size={20} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-8">
                {/* PROFILE CARD */}
                <div className="bg-slate-50 rounded-lg p-6 text-center border border-slate-100">
                  <div className="w-16 h-16 bg-white rounded-md mx-auto mb-4 flex items-center justify-center border border-slate-200 shadow-sm overflow-hidden">
                    {user?.user_metadata?.avatar_url ? (
                      <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <User size={32} className="text-slate-300" />
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900 mb-1">{user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Visitante'}</div>
                  
                  {user ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white text-slate-600 rounded border border-slate-200 text-[9px] font-bold uppercase tracking-widest mb-6">
                      Membro Premium
                    </div>
                  ) : (
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-6">Comunidade</div>
                  )}
                  
                  {!user ? (
                    <button 
                      onClick={() => { setIsMenuOpen(false); setIsAuthModalOpen(true); }}
                      className="w-full h-11 bg-slate-900 text-white rounded-md text-[11px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all"
                    >
                      Acessar Conta
                    </button>
                  ) : (
                    <button 
                      onClick={async () => { await auth.signOut(); setIsMenuOpen(false); navigate('/'); }}
                      className="flex items-center justify-center gap-2 w-full text-[10px] font-bold text-slate-400 hover:text-slate-900 uppercase tracking-widest transition-colors"
                    >
                      <LogOut size={14} /> Sair
                    </button>
                  )}
                </div>

                {/* MENU LINKS */}
                <div className="space-y-1">
                  <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Plataforma</h3>
                  <button onClick={() => { setIsMenuOpen(false); navigate('/cupons'); }} className="flex items-center gap-4 w-full p-3 rounded-md hover:bg-slate-50 transition-colors text-slate-600 font-bold text-sm">
                    <Bookmark size={18} /> Meus Cupons
                  </button>
                  <button onClick={() => { setIsMenuOpen(false); navigate('/favoritos'); }} className="flex items-center gap-4 w-full p-3 rounded-md hover:bg-slate-50 transition-colors text-slate-600 font-bold text-sm">
                    <Heart size={18} /> Meus Favoritos
                  </button>
                  <button onClick={() => { setIsMenuOpen(false); void openWhatsappGroupDirect(); }} className="flex items-center gap-4 w-full p-3 rounded-md hover:bg-slate-50 transition-colors text-slate-600 font-bold text-sm">
                    <MessageCircle size={18} /> Grupo VIP
                  </button>
                </div>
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
