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
  const activeClass = "text-black scale-105";
  const inactiveClass = "text-slate-300";

  const isActive = (path: string) => location.pathname === path;

  const closeAll = () => {
    setIsMenuOpen(false);
    setIsStoresOpen(false);
  };

  React.useEffect(() => {
    closeAll();
  }, [location.pathname]);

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
      {/* CATEGORY DRAWER */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-black/40 backdrop-blur-md z-[60]"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden fixed bottom-0 left-0 right-0 bg-white z-[70] p-10 shadow-2xl overflow-hidden will-change-transform"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-10">
                <h3 className="text-xl font-black text-black uppercase tracking-tighter">Categorias</h3>
                <button 
                  onClick={() => setIsMenuOpen(false)}
                  className="w-12 h-12 flex items-center justify-center text-slate-300 hover:text-black"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="grid gap-4 max-h-[60vh] overflow-y-auto no-scrollbar pb-20">
                {PRODUCT_CATEGORIES.map((cat) => (
                  <Link
                    key={cat}
                    to={`/categoria/${getCategorySlug(cat)}`}
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center justify-between py-4 border-b border-slate-50 group"
                  >
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] group-active:text-black">{cat}</span>
                    <ChevronRight size={14} className="text-slate-200 group-active:text-black shrink-0" />
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-slate-100 px-8 py-6 z-[80] flex justify-between items-center">
        <Link to="/" onClick={closeAll} className={`flex flex-col items-center gap-1 transition-all duration-300 ${isActive('/') ? activeClass : inactiveClass}`}>
          <Home size={22} strokeWidth={isActive('/') ? 3 : 2} />
        </Link>
        
        <button 
          onClick={() => {
            setIsStoresOpen(false);
            setIsMenuOpen(!isMenuOpen);
          }}
          className={`flex flex-col items-center gap-1 transition-all duration-300 ${isMenuOpen ? activeClass : inactiveClass}`}
        >
          <Grid size={22} strokeWidth={isMenuOpen ? 3 : 2} />
        </button>

        <Link to="/cupons" onClick={closeAll} className={`flex flex-col items-center gap-1 transition-all duration-300 ${location.pathname.startsWith('/cupons') ? activeClass : inactiveClass}`}>
          <Ticket size={22} strokeWidth={location.pathname.startsWith('/cupons') ? 3 : 2} />
        </Link>

        <button 
          onClick={() => openWhatsappGroupDirect()}
          className="flex flex-col items-center gap-1 text-amber-700 active:scale-95 transition-transform"
        >
          <MessageCircle size={22} strokeWidth={3} />
        </button>
      </nav>
    </>
  );
}
