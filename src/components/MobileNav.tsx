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
      {/* CATEGORY DRAWER */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.div 
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="lg:hidden fixed inset-y-0 left-0 w-[280px] bg-white z-[70] shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 bg-blue-600 text-white flex items-center justify-between">
                <h3 className="text-lg font-bold uppercase tracking-tight">Categorias</h3>
                <button onClick={() => setIsMenuOpen(false)}>
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-1">
                {PRODUCT_CATEGORIES.map((cat) => (
                  <Link
                    key={cat}
                    to={`/categoria/${getCategorySlug(cat)}`}
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center justify-between p-3 rounded-md hover:bg-gray-50 text-gray-700 font-medium"
                  >
                    <span>{cat}</span>
                    <ChevronRight size={16} className="text-gray-300" />
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-6 py-4 z-[50] flex justify-between items-center shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        <Link to="/" className={`flex flex-col items-center gap-1 transition-all ${isActive('/') ? activeClass : inactiveClass}`}>
          <Home size={22} />
        </Link>
        
        <button 
          onClick={() => setIsMenuOpen(true)}
          className={`flex flex-col items-center gap-1 transition-all ${isMenuOpen ? activeClass : inactiveClass}`}
        >
          <Grid size={22} />
        </button>

        <Link to="/cupons" className={`flex flex-col items-center gap-1 transition-all ${location.pathname.startsWith('/cupons') ? activeClass : inactiveClass}`}>
          <Ticket size={22} />
        </Link>

        <button 
          onClick={() => openWhatsappGroupDirect()}
          className="text-green-500 active:scale-95 transition-transform"
        >
          <MessageCircle size={24} />
        </button>
      </nav>
    </>
  );
}
