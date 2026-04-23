import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Grid, Ticket, MessageCircle, X, ChevronRight, Store } from 'lucide-react';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';
import { motion, AnimatePresence } from 'motion/react';

const PARTNER_STORES = [
  { name: 'Shopee', logo: '/logos/shopee.png' },
  { name: 'Amazon', logo: '/logos/amazon.png' },
  { name: 'Magalu', logo: '/logos/magazine-luiza-638838771436931812.png' },
  { name: 'Kabum', logo: '/logos/kabum-638973455463617518.png' },
  { name: 'C&A', logo: '/logos/cea.png' },
];

export function MobileNav() {
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isStoresOpen, setIsStoresOpen] = useState(false);
  const activeClass = "text-slate-900 scale-105";
  const inactiveClass = "text-slate-400";

  const isActive = (path: string) => location.pathname === path;

  const closeAll = () => {
    setIsMenuOpen(false);
    setIsStoresOpen(false);
  };

  // Close drawers when route changes via any means
  React.useEffect(() => {
    closeAll();
  }, [location.pathname]);

  // Scroll lock when any drawer is open
  React.useEffect(() => {
    if (isMenuOpen || isStoresOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMenuOpen, isStoresOpen]);

  return (
    <>
      {/* CATEGORY DRAWER OVERLAY */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-slate-900/10 backdrop-blur-sm z-[60]"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              className="lg:hidden fixed bottom-[72px] left-0 right-0 bg-white rounded-t-xl z-[70] p-6 shadow-2xl overflow-hidden will-change-transform border-t border-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-100 rounded-full mx-auto mb-6" />
              
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-slate-900">Categorias</h3>
                <button 
                  onClick={() => setIsMenuOpen(false)}
                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto no-scrollbar pb-8">
                {PRODUCT_CATEGORIES.map((cat) => (
                  <Link
                    key={cat}
                    to={`/categoria/${getCategorySlug(cat)}`}
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center justify-between p-4 bg-slate-50 rounded-lg active:bg-slate-100 transition-all group border border-slate-50"
                  >
                    <span className="text-[11px] font-bold text-slate-600 line-clamp-1">{cat}</span>
                    <ChevronRight size={14} className="text-slate-300 shrink-0" />
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* STORES DRAWER OVERLAY */}
      <AnimatePresence>
        {isStoresOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-slate-900/10 backdrop-blur-sm z-[60]"
              onClick={() => setIsStoresOpen(false)}
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              className="lg:hidden fixed bottom-[72px] left-0 right-0 bg-white rounded-t-xl z-[70] p-6 shadow-2xl overflow-hidden will-change-transform border-t border-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-100 rounded-full mx-auto mb-6" />
              
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-slate-900">Lojas Parceiras</h3>
                <button 
                  onClick={() => setIsStoresOpen(false)}
                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto no-scrollbar pb-8">
                {PARTNER_STORES.map((store) => (
                  <Link
                    key={store.name}
                    to="/"
                    state={{ platform: store.name }}
                    onClick={() => {
                      setIsStoresOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg active:bg-slate-100 transition-all border border-slate-100"
                  >
                    <div className="w-10 h-10 bg-white rounded border border-slate-100 p-1 flex items-center justify-center overflow-hidden shrink-0">
                      <img src={store.logo} alt={store.name} className="w-full h-full object-contain" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 truncate">{store.name}</div>
                      <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Ofertas</div>
                    </div>
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-slate-100 px-6 py-3 z-[80] flex justify-between items-center shadow-lg">
        <Link to="/" onClick={closeAll} className={`flex flex-col items-center gap-1 transition-all duration-300 ${isActive('/') ? activeClass : inactiveClass}`}>
          <Home size={20} strokeWidth={isActive('/') ? 2.5 : 2} />
          <span className="text-[9px] font-bold uppercase tracking-widest">Início</span>
        </Link>
        
        <button 
          onClick={() => {
            setIsStoresOpen(false);
            setIsMenuOpen(!isMenuOpen);
          }}
          className={`flex flex-col items-center gap-1 transition-all duration-300 ${isMenuOpen ? activeClass : inactiveClass}`}
        >
          <Grid size={20} strokeWidth={isMenuOpen ? 2.5 : 2} />
          <span className="text-[9px] font-bold uppercase tracking-widest">Menu</span>
        </button>

        <button 
          onClick={() => {
            setIsMenuOpen(false);
            setIsStoresOpen(!isStoresOpen);
          }}
          className={`flex flex-col items-center gap-1 transition-all duration-300 ${isStoresOpen ? activeClass : inactiveClass}`}
        >
          <Store size={20} strokeWidth={isStoresOpen ? 2.5 : 2} />
          <span className="text-[9px] font-bold uppercase tracking-widest">Lojas</span>
        </button>

        <Link to="/cupons" onClick={closeAll} className={`flex flex-col items-center gap-1 transition-all duration-300 ${location.pathname.startsWith('/cupons') ? activeClass : inactiveClass}`}>
          <Ticket size={20} strokeWidth={location.pathname.startsWith('/cupons') ? 2.5 : 2} />
          <span className="text-[9px] font-bold uppercase tracking-widest">Cupons</span>
        </Link>

        <button 
          onClick={() => openWhatsappGroupDirect()}
          className="flex flex-col items-center gap-1 text-emerald-500 hover:scale-105 transition-transform"
        >
          <MessageCircle size={20} strokeWidth={2.5} />
          <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600">VIP</span>
        </button>
      </nav>
    </>
  );
}
