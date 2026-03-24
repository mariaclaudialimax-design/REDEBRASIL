import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { supabase } from '@/src/lib/supabase';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, ExternalLink, TrendingUp, Clock, Bookmark, BookmarkCheck, Heart } from 'lucide-react';

interface ProductListCardProps {
  product: Product;
}

export const ProductListCard: React.FC<ProductListCardProps> = ({ product }) => {
  const [isSaved, setIsSaved] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      if (user) checkIsSaved(user.id);
    });
  }, [product.id]);

  async function checkIsSaved(userId: string) {
    const { data } = await supabase
      .from('saved_promotions')
      .select('id')
      .eq('user_id', userId)
      .eq('product_id', product.id)
      .single();
    
    if (data) setIsSaved(true);
  }

  const trendCount = React.useMemo(() => {
    const hash = product.id.split('').reduce((acc, char) => char.charCodeAt(0) + acc, 0);
    return (1.1 + (hash % 18) / 10).toFixed(1) + 'K';
  }, [product.id]);

  async function toggleSave(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) {
      alert('Faça login para salvar promoções!');
      return;
    }

    setLoading(true);
    if (isSaved) {
      await supabase
        .from('saved_promotions')
        .delete()
        .eq('user_id', user.id)
        .eq('product_id', product.id);
      setIsSaved(false);
    } else {
      await supabase
        .from('saved_promotions')
        .insert([{ user_id: user.id, product_id: product.id }]);
      setIsSaved(true);
    }
    setLoading(false);
  }

  const getPlatformStyles = (platform: string) => {
    const p = platform.toLowerCase();
    if (p.includes('shopee')) return { bg: 'bg-[#ee4d2d]', text: 'text-white', hover: 'hover:bg-[#e04020]', shadow: 'shadow-orange-100', badge: 'bg-[#ee4d2d]/10 text-[#ee4d2d]' };
    if (p.includes('amazon')) return { bg: 'bg-[#232f3e]', text: 'text-white', hover: 'hover:bg-[#1a242f]', shadow: 'shadow-slate-200', badge: 'bg-[#232f3e]/10 text-[#232f3e]' };
    if (p.includes('mercado livre')) return { bg: 'bg-[#fff159]', text: 'text-[#2d3277]', hover: 'hover:bg-[#f5e640]', shadow: 'shadow-yellow-100', badge: 'bg-[#fff159]/30 text-[#2d3277]' };
    if (p.includes('aliexpress')) return { bg: 'bg-[#ff4747]', text: 'text-white', hover: 'hover:bg-[#e63e3e]', shadow: 'shadow-red-100', badge: 'bg-[#ff4747]/10 text-[#ff4747]' };
    if (p.includes('magalu')) return { bg: 'bg-[#0086ff]', text: 'text-white', hover: 'hover:bg-[#0076e0]', shadow: 'shadow-blue-100', badge: 'bg-[#0086ff]/10 text-[#0086ff]' };
    return { bg: 'bg-primary', text: 'text-gray-900', hover: 'hover:bg-primary-dark', shadow: 'shadow-yellow-100', badge: 'bg-primary/10 text-primary-dark' };
  };

  const styles = getPlatformStyles(product.platform);

  const discount = product.old_price > product.price 
    ? Math.round((1 - product.price / product.old_price) * 100) 
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      className="bg-white rounded-[1.5rem] sm:rounded-3xl p-3.5 sm:p-5 md:p-6 shadow-sm border border-gray-100 hover:shadow-xl hover:shadow-yellow-100/50 transition-all flex gap-3 sm:gap-4 md:gap-8 group relative w-full overflow-hidden"
    >
      {/* Image Section */}
      <Link to={`/produto/${product.slug}`} className="shrink-0 w-24 h-24 md:w-40 md:h-40 bg-gray-50 rounded-2xl overflow-hidden relative">
        <img
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-110"
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
        />
        {discount > 0 && (
          <div className="absolute top-2 left-2 bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm">
            -{discount}%
          </div>
        )}
      </Link>

      {/* Content Section */}
      <div className="flex-grow flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <span className={`text-[10px] font-black uppercase tracking-widest ${styles.badge} px-2 py-0.5 rounded-full`}>
                {product.platform}
              </span>
            </div>
          </div>
          
          <Link to={`/produto/${product.slug}`} className="block mb-2">
            <h2 className="text-base md:text-xl font-bold text-gray-900 line-clamp-2 group-hover:text-primary-dark transition-colors leading-tight">
              {product.name}
            </h2>
          </Link>
        </div>

        <div className="flex flex-col gap-4 mt-4 w-full">
          <div className="flex items-baseline gap-2">
            <span className="text-xl md:text-3xl font-black text-gray-900 leading-none">
              R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            {product.old_price > product.price && (
              <span className="text-xs md:text-sm text-gray-400 line-through font-medium">
                R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 md:gap-4 w-full">
            <div className="flex items-center justify-between sm:justify-start gap-4 flex-grow sm:flex-initial">
               <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-gray-400 font-bold text-[9px] uppercase tracking-tighter hover:text-primary transition-colors cursor-pointer group/msg">
                    <MessageSquare size={14} className="group-hover/msg:scale-110 transition-transform" /> 
                    <span className="hidden xs:inline">Comentar</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-500 font-bold text-[9px] uppercase tracking-tighter">
                    <TrendingUp size={14} /> {trendCount}
                  </div>
               </div>

               
               <div className="flex items-center gap-2">
                 <button 
                   onClick={toggleSave}
                   disabled={loading}
                   className={`flex items-center gap-1 font-black text-[10px] uppercase tracking-widest transition-all p-2.5 rounded-xl border-2 ${
                     isSaved 
                       ? 'bg-orange-50 border-orange-200 text-orange-600 shadow-sm' 
                       : 'bg-white border-gray-100 text-gray-400 hover:border-primary/30 hover:text-primary'
                   }`}
                 >
                   {isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
                   <span className="hidden lg:inline">{isSaved ? 'Salva' : 'Salvar'}</span>
                 </button>
                 
                 <button 
                   onClick={(e) => {
                     e.preventDefault();
                     e.stopPropagation();
                     const text = `🔥 *OFERTA IMPERDÍVEL!* \n\n*${product.name}*\n\n💰 Por apenas *R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n\n✅ Confira aqui: ${window.location.origin}/r/${product.id}\n\n🇧🇷 *Rede Brasil Ofertas*`;
                     navigator.clipboard.writeText(text);
                     alert('🚀 Oferta copiada!');
                   }}
                   className="p-2.5 bg-gray-50 text-gray-400 border border-gray-100 rounded-xl hover:bg-slate-900 hover:text-white transition-all flex items-center justify-center shrink-0"
                 >
                   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                 </button>
               </div>
            </div>

            <Link
              to={`/produto/${product.slug}`}
              className={`${styles.bg} ${styles.hover} ${styles.text} px-3 py-3 sm:px-6 rounded-xl font-black text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-[0.2em] flex items-center justify-center gap-1.5 sm:gap-2 transition-all shadow-lg ${styles.shadow} text-center group/cta w-full sm:w-auto shrink-0 whitespace-nowrap overflow-hidden`}
            >
              <span className="truncate">Ver promoção</span> <ExternalLink size={14} className="shrink-0 group-hover/cta:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

