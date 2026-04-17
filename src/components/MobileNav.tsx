import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Grid, Ticket, MessageCircle, X, ChevronRight } from 'lucide-react';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';

export function MobileNav() {
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const activeClass = "text-blue-600";
  const inactiveClass = "text-slate-400";

  const isActive = (path: string) => location.pathname === path;

  return (
    <>
      {/* CATEGORY DRAWER OVERLAY */}
      {isMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-slate-900/20 backdrop-blur-[2px] z-[60] transition-opacity duration-300"
          onClick={() => setIsMenuOpen(false)}
        >
          <div 
            className="absolute bottom-[65px] left-0 right-0 bg-white border-t border-slate-200 p-6 shadow-[0_-10px_40px_rgba(0,0,0,0.1)] animate-in slide-in-from-bottom-full duration-300 ease-out"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Categorias</h3>
              <button 
                onClick={() => setIsMenuOpen(false)}
                className="w-8 h-8 flex items-center justify-center text-slate-400"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1 max-h-[50vh] overflow-y-auto no-scrollbar pb-4">
              {PRODUCT_CATEGORIES.map((cat) => (
                <Link
                  key={cat}
                  to={`/categoria/${getCategorySlug(cat)}`}
                  onClick={() => setIsMenuOpen(false)}
                  className="flex items-center justify-between p-4 border-b border-slate-50 active:bg-slate-50 transition-colors"
                >
                  <span className="text-[13px] font-bold text-slate-800">{cat}</span>
                  <ChevronRight size={14} className="text-slate-300" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-lg border-t border-slate-100 px-6 py-3 z-50 flex justify-between items-center shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
        <Link to="/" className={`flex flex-col items-center gap-1 transition-colors ${isActive('/') ? activeClass : inactiveClass}`}>
          <Home size={20} />
          <span className="text-[10px] font-black uppercase tracking-tighter">Início</span>
        </Link>
        
        <button 
          onClick={() => setIsMenuOpen(true)}
          className={`flex flex-col items-center gap-1 transition-colors ${location.pathname.startsWith('/categoria') ? activeClass : inactiveClass}`}
        >
          <Grid size={20} />
          <span className="text-[10px] font-black uppercase tracking-tighter">Categorias</span>
        </button>

        <Link to="/cupons" className={`flex flex-col items-center gap-1 transition-colors ${location.pathname.startsWith('/cupons') ? activeClass : inactiveClass}`}>
          <Ticket size={20} />
          <span className="text-[10px] font-black uppercase tracking-tighter">Cupons</span>
        </Link>

        <button 
          onClick={() => openWhatsappGroupDirect()}
          className="flex flex-col items-center gap-1 text-emerald-500"
        >
          <MessageCircle size={20} />
          <span className="text-[10px] font-black uppercase tracking-tighter">VIP</span>
        </button>
      </nav>
    </>
  );
}
