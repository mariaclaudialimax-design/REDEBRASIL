import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Grid, Ticket, MessageCircle, X, ChevronRight } from 'lucide-react';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';
import { motion, AnimatePresence } from 'motion/react';

export function MobileNav() {
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const activeClass = "text-blue-600 scale-110";
  const inactiveClass = "text-gray-400";

  const isActive = (path: string) => location.pathname === path;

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
              className="lg:hidden fixed inset-0 bg-black/20 backdrop-blur-sm z-[60]"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="lg:hidden fixed bottom-0 left-0 right-0 bg-white rounded-t-[32px] z-[70] p-8 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-1.5 bg-gray-100 rounded-full mx-auto mb-8" />
              
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-black text-gray-900 tracking-tight">Categorias</h3>
                <button 
                  onClick={() => setIsMenuOpen(false)}
                  className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-gray-400"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 max-h-[60vh] overflow-y-auto no-scrollbar pb-10">
                {PRODUCT_CATEGORIES.map((cat) => (
                  <Link
                    key={cat}
                    to={`/categoria/${getCategorySlug(cat)}`}
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl active:bg-blue-50 active:text-blue-600 transition-all group"
                  >
                    <span className="text-sm font-bold text-gray-700 group-active:text-blue-600">{cat}</span>
                    <ChevronRight size={18} className="text-gray-300 group-active:text-blue-400" />
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-gray-100 px-8 py-4 z-50 flex justify-between items-center shadow-2xl">
        <Link to="/" className={`flex flex-col items-center gap-1 transition-all duration-300 ${isActive('/') ? activeClass : inactiveClass}`}>
          <Home size={22} strokeWidth={isActive('/') ? 2.5 : 2} />
          <span className="text-[10px] font-bold">Início</span>
        </Link>
        
        <button 
          onClick={() => setIsMenuOpen(true)}
          className={`flex flex-col items-center gap-1 transition-all duration-300 ${location.pathname.startsWith('/categoria') ? activeClass : inactiveClass}`}
        >
          <Grid size={22} strokeWidth={location.pathname.startsWith('/categoria') ? 2.5 : 2} />
          <span className="text-[10px] font-bold">Menu</span>
        </button>

        <Link to="/cupons" className={`flex flex-col items-center gap-1 transition-all duration-300 ${location.pathname.startsWith('/cupons') ? activeClass : inactiveClass}`}>
          <Ticket size={22} strokeWidth={location.pathname.startsWith('/cupons') ? 2.5 : 2} />
          <span className="text-[10px] font-bold">Cupons</span>
        </Link>

        <button 
          onClick={() => openWhatsappGroupDirect()}
          className="flex flex-col items-center gap-1 text-emerald-500 hover:scale-110 transition-transform"
        >
          <MessageCircle size={22} strokeWidth={2.5} />
          <span className="text-[10px] font-bold">VIP</span>
        </button>
      </nav>
    </>
  );
}
