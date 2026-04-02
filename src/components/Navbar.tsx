import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';
import {
  Bell,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  User,
  Home,
  MessageCircle,
  LogOut,
  Bookmark,
  ShieldCheck,
  Heart,
  Store,
  Search,
  LayoutGrid,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useWhatsAppGroupsModal } from '@/src/components/WhatsAppGroupsModal';
import { AuthModal } from '@/src/components/AuthModal';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
  searchQuery?: string;
}

const MenuLink = ({
  icon,
  label,
  badge,
  onClick,
  variant = 'default',
}: {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  onClick?: () => void;
  variant?: 'default' | 'danger' | 'highlight';
}) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center justify-between p-3 rounded-md transition-all active:scale-[0.98] group ${
      variant === 'danger' ? 'hover:bg-red-50' : 'hover:bg-blue-50/50'
    }`}
  >
    <div className="flex items-center gap-4">
      <div
        className={`p-2 rounded-md transition-colors ${
          variant === 'danger'
            ? 'bg-red-50 text-red-500'
            : 'bg-gray-50 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-600'
        }`}
      >
        {icon}
      </div>
      <div className="flex flex-col items-start">
        <span className={`text-sm font-semibold tracking-tight ${variant === 'danger' ? 'text-red-600' : 'text-slate-700'}`}>
          {label}
        </span>
      </div>
    </div>
    <div className="flex items-center gap-2">
      {badge && (
        <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 uppercase">
          {badge}
        </span>
      )}
      <ChevronRight size={16} className="text-gray-300 group-hover:text-blue-300" />
    </div>
  </button>
);

export function Navbar({ onSearch, onPlatformSelect, searchQuery = '' }: NavbarProps) {
  const { openWhatsAppGroupsModal } = useWhatsAppGroupsModal();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalInitialStep, setAuthModalInitialStep] = useState<'initial' | 'email-entry'>('initial');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);
  const [searchValue, setSearchValue] = useState('');
  const lastEmittedSearchRef = useRef<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const menuPanelRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      const trimmed = searchValue.trim();
      onSearch(trimmed);
      lastEmittedSearchRef.current = trimmed;
      if (location.pathname !== '/') navigate('/');
      setIsSearchOpen(false);
    }
  };

  const handleSearchChange = (nextValue: string) => {
    setSearchValue(nextValue);
  };

  useEffect(() => {
    setSearchValue(searchQuery);
    lastEmittedSearchRef.current = searchQuery.trim();
  }, [searchQuery]);

  useEffect(() => {
    if (!onSearch) return;
    const trimmed = searchValue.trim();
    if (lastEmittedSearchRef.current === trimmed) return;

    const delay = trimmed ? 250 : 0;
    const timer = window.setTimeout(() => {
      onSearch(trimmed);
      lastEmittedSearchRef.current = trimmed;
      if (location.pathname !== '/') navigate('/');
    }, delay);

    return () => window.clearTimeout(timer);
  }, [searchValue, onSearch, location.pathname, navigate]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setIsNotificationsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const scrollY = window.scrollY;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyPosition = document.body.style.position;
    const previousBodyTop = document.body.style.top;
    const previousBodyWidth = document.body.style.width;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (menuPanelRef.current?.contains(target)) return;
      if (menuTriggerRef.current?.contains(target)) return;
      setIsMenuOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.position = previousBodyPosition;
      document.body.style.top = previousBodyTop;
      document.body.style.width = previousBodyWidth;
      window.scrollTo(0, scrollY);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  const handlePlatformClick = (platform: string | null) => {
    if (!platform && onSearch) {
      setSearchValue('');
      onSearch('');
      lastEmittedSearchRef.current = '';
    }
    if (location.pathname !== '/') {
      navigate('/', { state: { platform } });
    } else if (onPlatformSelect) {
      onPlatformSelect(platform);
    }
    setIsMenuOpen(false);
  };

  const handleCategoryClick = (category: string) => {
    navigate(`/categoria/${getCategorySlug(category)}`);
    setIsCategoriesOpen(false);
    setIsMenuOpen(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsMenuOpen(false);
    navigate('/');
  };

  const openAuthModal = (step: 'initial' | 'email-entry' = 'initial') => {
    setAuthModalInitialStep(step);
    setIsMenuOpen(false);
    setIsAuthModalOpen(true);
  };

  return (
    <header className="sticky top-0 z-50 w-full overflow-x-clip bg-white backdrop-blur-xl border-b border-gray-200 shadow-[0_4px_15px_-3px_rgba(0,0,0,0.05)] font-sans">
      <div className="max-w-[1400px] mx-auto w-full min-w-0 px-4 md:px-8 h-18 flex items-center justify-between gap-2 md:gap-4">
        <Link to="/" onClick={() => handlePlatformClick(null)} className="flex min-w-0 items-center group shrink">
          <div className="min-w-0 flex flex-col justify-center">
            <span className="brand-wordmark-title truncate">
              <span className="brand-wordmark-prefix">Rede</span><span className="brand-wordmark-emphasis">Brasil</span>
            </span>
            <span className="brand-wordmark-subtitle truncate">Ofertas</span>
          </div>
        </Link>

        <div className="hidden md:flex items-center gap-3 flex-1 max-w-4xl justify-center mx-6">
          <div className="flex-1 max-w-xl">
            <form onSubmit={handleSearchSubmit} className="relative w-full group">
              <input
                type="text"
                placeholder="O que você está procurando hoje?"
                value={searchValue}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full h-11 pl-12 pr-6 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400/50 focus:border-blue-400 transition-all group-hover:bg-white"
              />
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-hover:text-amber-500 transition-colors" size={18} />
            </form>
          </div>

          <div className="relative shrink-0">
            <div className="inline-flex h-11 items-center gap-1 rounded-full border border-slate-200 bg-slate-50/90 px-1.5 shadow-[0_3px_10px_rgba(15,23,42,0.03)]">
              <button
                onClick={() => setIsCategoriesOpen((value) => !value)}
                className="inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-slate-700 transition-all hover:bg-white hover:text-slate-900"
                aria-label="Abrir categorias"
                title="Categorias"
              >
                <LayoutGrid size={17} className="text-blue-600" />
                <span className="hidden lg:inline">Categorias</span>
                <ChevronDown size={16} className={`text-slate-400 transition-transform ${isCategoriesOpen ? 'rotate-180' : ''}`} />
              </button>

              <span className="h-4 w-px bg-slate-200" />

              <Link
                to="/contato"
                className="inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-slate-600 transition-all hover:bg-white hover:text-slate-800"
                aria-label="Contato"
                title="Contato"
              >
                <MessageCircle size={16} className="text-slate-500" />
                <span className="hidden xl:inline">Contato</span>
              </Link>
            </div>

            <AnimatePresence>
              {isCategoriesOpen && (
                <>
                  <div className="fixed inset-0 z-[55]" onClick={() => setIsCategoriesOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    className="absolute right-0 top-full mt-3 z-[60] w-[560px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.14)]"
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-[linear-gradient(135deg,#f8fbff_0%,#ffffff_55%,#f8fafc_100%)] px-5 py-4">
                      <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-blue-600">Explorar por categoria</div>
                        <div className="mt-1 text-sm font-medium text-slate-500">
                          Acesse rápido os temas mais fortes do feed de ofertas.
                        </div>
                      </div>
                      <button
                        onClick={() => setIsCategoriesOpen(false)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-4">
                      {PRODUCT_CATEGORIES.map((category) => (
                        <button
                          key={category}
                          onClick={() => handleCategoryClick(category)}
                          className="text-left rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:bg-blue-50/70"
                        >
                          <span className="block text-sm font-semibold leading-snug text-slate-800">{category}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          <button
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-full border border-gray-100 text-slate-600 hover:bg-gray-50 transition-colors"
          >
            <Search size={20} />
          </button>

          <div className="relative hidden md:block">
            <button
              onClick={() => {
                setIsNotificationsOpen((prev) => !prev);
                if (!isNotificationsOpen) setHasUnreadNotifications(false);
              }}
              className="relative w-10 h-10 flex items-center justify-center rounded-full border border-gray-100 text-slate-600 hover:bg-gray-50 transition-colors"
              aria-label="Abrir notificações"
              title="Notificações"
            >
              <Bell size={20} />
              {hasUnreadNotifications && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-[#2563EB] rounded-full border-2 border-white" />
              )}
            </button>
            <AnimatePresence>
              {isNotificationsOpen && (
                <>
                  <div className="fixed inset-0 z-[55]" onClick={() => setIsNotificationsOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    className="absolute right-0 top-full mt-3 z-[60] w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg p-3"
                  >
                    <div className="px-2 pb-2 border-b border-slate-100">
                      <div className="text-sm font-semibold text-slate-900">Atalhos rápidos</div>
                      <div className="text-xs text-slate-500">Acesse ações importantes em 1 clique.</div>
                    </div>
                    <div className="pt-2 space-y-1">
                      <button
                        onClick={() => {
                          setIsNotificationsOpen(false);
                          navigate('/cupons');
                        }}
                        className="w-full text-left rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Ver cupons em destaque
                      </button>
                      <button
                        onClick={() => {
                          setIsNotificationsOpen(false);
                          navigate('/contato');
                        }}
                        className="w-full text-left rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Falar com o time
                      </button>
                      <button
                        onClick={() => {
                          setIsNotificationsOpen(false);
                          openWhatsAppGroupsModal();
                        }}
                        className="w-full text-left rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Entrar no grupo WhatsApp
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <button
            ref={menuTriggerRef}
            onClick={() => setIsMenuOpen(true)}
            className="flex items-center gap-2 p-1 pl-3 rounded-full border border-gray-100 hover:border-[#FF6A00] transition-all bg-white shadow-sm"
          >
            <div className="w-8 h-8 rounded-full bg-[#0B1B4D] flex items-center justify-center overflow-hidden border border-gray-100">
              {user?.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <User size={18} className="text-white" />
              )}
            </div>
            <Menu size={20} className="mr-2 text-[#475569]" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="md:hidden border-t border-gray-100 overflow-hidden bg-white shadow-inner"
          >
            <form onSubmit={handleSearchSubmit} className="p-4">
              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  placeholder="Buscar ofertas..."
                  value={searchValue}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full h-12 pl-12 pr-6 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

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
              ref={menuPanelRef}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 h-[100dvh] max-h-[100dvh] w-full max-w-[340px] bg-white z-[70] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-grow overflow-y-auto no-scrollbar p-4 space-y-6 pt-4 pb-[calc(env(safe-area-inset-bottom)+3rem)]">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 relative">
                  <button
                    onClick={() => setIsMenuOpen(false)}
                    className="absolute top-4 right-4 p-1.5 hover:bg-white rounded-md transition-colors shadow-sm md:hidden"
                  >
                    <X size={18} className="text-slate-400" />
                  </button>

                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-md bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm">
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
                      <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">Membro Especial</span>
                    </div>
                  </div>
                  {!user && (
                    <button
                      onClick={() => openAuthModal('initial')}
                      className="w-full bg-white border border-slate-200 py-2.5 rounded-md text-xs font-black text-blue-600 hover:bg-blue-50 transition-all shadow-sm"
                    >
                      Entrar na conta
                    </button>
                  )}
                  {!user && (
                    <button
                      onClick={() => openAuthModal('email-entry')}
                      className="mt-3 w-full text-center text-[11px] font-bold text-slate-500 hover:text-blue-600 transition-colors"
                    >
                      Cadastre-se
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <MenuLink icon={<Home size={20} />} label="Início" onClick={() => handlePlatformClick(null)} />
                  <MenuLink icon={<MessageCircle size={20} />} label="Contato" onClick={() => { setIsMenuOpen(false); navigate('/contato'); }} />
                  <MenuLink icon={<Heart size={20} />} label="Minhas Curtidas" badge="12" onClick={() => navigate('/favoritos')} />
                  <MenuLink icon={<Bookmark size={20} />} label="Salvas" onClick={() => navigate('/salvos')} />
                </div>

                <div className="space-y-1 pt-4 border-t border-gray-50">
                  <div className="px-2 pb-2">
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                      Categorias
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 px-2">
                    {PRODUCT_CATEGORIES.map((category) => (
                      <button
                        key={category}
                        onClick={() => handleCategoryClick(category)}
                        className="text-left p-3 bg-gray-50 rounded-md hover:bg-blue-50 transition-all border border-transparent hover:border-blue-200"
                      >
                        <span className="block text-xs font-semibold text-slate-700 leading-snug line-clamp-2">{category}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1 pt-4 border-t border-gray-50">
                  <div className="grid grid-cols-2 gap-2 px-2">
                    <button onClick={() => handlePlatformClick('Shopee')} className="flex items-center gap-2 p-3 bg-gray-50 rounded-md hover:bg-blue-50 transition-all border border-transparent hover:border-blue-200">
                      <Store size={16} className="text-blue-500" />
                      <span className="text-xs font-bold text-slate-600">Shopee</span>
                    </button>
                    <button onClick={() => handlePlatformClick('Amazon')} className="flex items-center gap-2 p-3 bg-gray-50 rounded-md hover:bg-blue-50 transition-all border border-transparent hover:border-blue-200">
                      <Store size={16} className="text-blue-500" />
                      <span className="text-xs font-bold text-slate-600">Amazon</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1 pt-4 border-t border-gray-50">
                  <MenuLink
                    icon={(
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="#25D366">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                      </svg>
                    )}
                    label="Grupo WhatsApp"
                    badge="VIP"
                    onClick={() => {
                      setIsMenuOpen(false);
                      openWhatsAppGroupsModal();
                    }}
                  />
                  <MenuLink icon={<ShieldCheck size={20} />} label="Segurança" onClick={() => navigate('/politica-de-privacidade')} />
                </div>
                <div className="mt-2 rounded-xl border-t border-gray-100 bg-slate-50/50 p-2 pt-4">
                  {user ? (
                    <MenuLink icon={<LogOut size={20} />} label="Sair da conta" variant="danger" onClick={handleLogout} />
                  ) : (
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 px-2 uppercase tracking-widest">
                      <span>Versão 2.4.0</span>
                      <span className="flex items-center gap-1">
                        <ShieldCheck size={12} /> 100% Verificado
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="hidden border-t border-gray-50 bg-slate-50/50 p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem+1rem)]">
                {user ? (
                  <MenuLink icon={<LogOut size={20} />} label="Sair da conta" variant="danger" onClick={handleLogout} />
                ) : (
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 px-2 uppercase tracking-widest">
                    <span>Versão 2.4.0</span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck size={12} /> 100% Verificado
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AuthModal
        isOpen={isAuthModalOpen}
        initialStep={authModalInitialStep}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </header>
  );
}
