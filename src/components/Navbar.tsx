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
  const [scrolled, setScrolled] = useState(false);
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
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    auth.getUser().then(({ data: { user } }) => setUser(user));
    const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <header className={`sticky top-0 z-50 w-full transition-all duration-500 ${scrolled ? 'bg-white/80 backdrop-blur-xl border-b border-slate-100 py-2' : 'bg-transparent py-4'}`}>
      <div className="max-w-[1280px] mx-auto px-6 md:px-12 flex items-center justify-between gap-8">
        
        {/* LOGO AREA - PRESTIGE STYLE */}
        <Link to="/" className="flex items-center shrink-0 group">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-black text-white flex items-center justify-center font-black text-xl transition-transform group-hover:rotate-90 duration-500">
              R
            </div>
            <div className="flex flex-col">
              <span className="text-[14px] font-black tracking-[0.4em] text-black uppercase leading-none">REDE BRASIL</span>
              <span className="text-[8px] font-bold tracking-[0.2em] text-slate-400 uppercase mt-1">Curadoria de Elite</span>
            </div>
          </div>
        </Link>

        {/* NAVIGATION LINKS (Editorial Style) */}
        <nav className="hidden lg:flex items-center gap-8">
          <button 
            onClick={() => setIsCategoriesOpen(!isCategoriesOpen)}
            className="group flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 hover:text-black transition-colors"
          >
            Categorias
            <ChevronDown size={12} className={`transition-transform duration-300 ${isCategoriesOpen ? 'rotate-180' : ''}`} />
          </button>
          <Link to="/cupons" className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 hover:text-black transition-colors">
            Cupons
          </Link>
          <button 
             onClick={() => openWhatsappGroupDirect()}
             className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700 hover:text-amber-900 transition-colors"
          >
            Canal VIP
          </button>
        </nav>

        {/* SEARCH & ACTIONS */}
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className="w-10 h-10 flex items-center justify-center text-black hover:bg-black hover:text-white transition-all"
          >
            <Search size={18} />
          </button>

          <button 
            onClick={() => setIsMenuOpen(true)}
            className="w-10 h-10 flex items-center justify-center text-black hover:bg-black hover:text-white transition-all"
          >
            <Menu size={18} />
          </button>
        </div>
      </div>

      {/* SEARCH OVERLAY (Full Width) */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute inset-x-0 top-full bg-white border-b border-slate-100 p-8 shadow-2xl"
          >
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-4">
              <input
                autoFocus
                type="text"
                placeholder="O QUE VOCÊ PROCURA HOJE?"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="flex-1 bg-transparent border-b-2 border-black py-4 text-2xl font-black uppercase tracking-tight outline-none placeholder:text-slate-200"
              />
              <button type="submit" className="w-16 h-16 bg-black text-white flex items-center justify-center hover:bg-slate-800 transition-all">
                <ArrowRight size={24} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CATEGORIES OVERLAY */}
      <AnimatePresence>
        {isCategoriesOpen && (
          <>
            <div className="fixed inset-0 z-[55] bg-black/5 backdrop-blur-sm" onClick={() => setIsCategoriesOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-0 right-0 top-full z-[60] bg-white border-b border-slate-100 shadow-2xl p-12"
            >
              <div className="max-w-[1280px] mx-auto">
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-8">
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        navigate(`/categoria/${getCategorySlug(cat)}`);
                        setIsCategoriesOpen(false);
                      }}
                      className="text-left group"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 group-hover:text-black transition-colors block mb-1">Explore</span>
                      <span className="text-sm font-black uppercase text-slate-900 group-hover:translate-x-1 transition-transform block">{cat}</span>
                    </button>
                  ))}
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

// Reuse ArrowRight from lucide-react if needed, or define locally
const ArrowRight = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter">
    <path d="M5 12h14M12 5l7 7-7 7" />
  </svg>
);
