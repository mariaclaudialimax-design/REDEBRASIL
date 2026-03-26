import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { supabase } from '@/src/lib/supabase';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, ExternalLink, TrendingUp, Clock, Bookmark, BookmarkCheck, Heart, ChevronRight } from 'lucide-react';

interface ProductListCardProps {
  product: Product;
}

export const ProductListCard: React.FC<ProductListCardProps> = ({ product }) => {
  const [isSaved, setIsSaved] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);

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
      className="group relative bg-white rounded-2xl md:rounded-[28px] p-3 md:p-4 border border-gray-100/50 shadow-sm hover:shadow-md transition-all duration-300 flex items-center gap-4 md:gap-7 min-h-[130px] w-full overflow-hidden"
    >
      {/* 🖼️ Imagem Miniatura */}
      <div className="relative w-24 h-24 md:w-32 md:h-32 shrink-0 bg-gray-50/50 rounded-xl md:rounded-2xl p-2 flex items-center justify-center overflow-hidden border border-gray-50">
        <img
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-contain mix-blend-multiply group-hover:scale-110 transition-transform duration-500"
          loading="lazy"
        />
        <div className={`absolute bottom-1.5 left-1.5 ${styles.bg} ${styles.text} px-1.5 py-0.5 rounded-md text-[8px] font-medium uppercase tracking-tighter shadow-lg ${styles.shadow}/20 transition-all border border-white/10`}>
           {product.platform}
        </div>
      </div>

      {/* 📝 Informações - Lado Direito */}
      <div className="flex-grow flex flex-col justify-between self-stretch min-w-0 py-0.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <Link to={`/${product.slug}`} className="block group-hover:text-[#FDB913] transition-colors flex-grow">
              <h3 className="text-[13px] md:text-[15px] font-bold text-slate-800 line-clamp-2 leading-tight">
                {product.name}
              </h3>
            </Link>
            <span className="shrink-0 text-[9px] font-bold text-gray-300 flex items-center gap-1 uppercase tracking-widest hidden sm:flex">
               <Clock size={10} /> 12m
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
            <span className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-widest border-l border-gray-100 pl-2">
              Vendido por <span className="text-slate-800 group-hover:text-[#FDB913] transition-colors">{product.platform}</span>
            </span>
            {discount > 0 && (
               <div className="bg-[#008D36]/5 text-[#008D36] px-1.5 py-0.5 rounded text-[9px] font-black uppercase border border-[#008D36]/10">
                  -{discount}%
               </div>
            )}
          </div>
        </div>

        {/* 🔘 Ações - Rodapé compactado */}
        <div className="flex items-center justify-between gap-4 mt-auto">
          {/* Social (Discreto) */}
          <div className="flex items-center gap-2 relative">
             <div className="flex items-center gap-1 px-2 py-1 bg-gray-50/80 rounded-full text-[9px] md:text-[10px] font-bold text-gray-400 border border-gray-100/50">
                <TrendingUp size={12} className="text-[#008D36]" /> 1.2K°
             </div>
             
             {/* WhatsApp Share Button & Menu */}
             <div className="relative">
                <button 
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowShareMenu(!showShareMenu);
                  }}
                  className="flex items-center justify-center w-7 h-7 bg-white border border-gray-100 rounded-full text-[#25D366] hover:bg-gray-50 transition-colors shadow-sm"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                </button>

                <AnimatePresence>
                  {showShareMenu && (
                    <>
                      <div className="fixed inset-0 z-[60]" onClick={() => setShowShareMenu(false)} />
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute bottom-full left-0 mb-2 w-40 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-[70] overflow-hidden"
                      >
                         <button 
                           onClick={(e) => {
                             e.preventDefault();
                             e.stopPropagation();
                             const text = `🔥 *OFERTA IMPERDÍVEL!* \n\n*${product.name}*\n\n💰 Por apenas *R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n\n✅ Confira aqui: ${window.location.origin}/r/${product.id}`;
                             window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
                             setShowShareMenu(false);
                           }}
                           className="w-full px-3 py-2 flex items-center gap-2.5 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                         >
                            <div className="w-6 h-6 flex items-center justify-center text-[#25D366]">
                               <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                            </div>
                            Whatsapp
                         </button>
                         <button 
                           onClick={(e) => {
                             e.preventDefault();
                             e.stopPropagation();
                             const url = `${window.location.origin}/${product.slug}`;
                             navigator.clipboard.writeText(url);
                             alert('Link copiado!');
                             setShowShareMenu(false);
                           }}
                           className="w-full px-3 py-2 flex items-center gap-2.5 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors border-t border-gray-50"
                         >
                            <div className="w-6 h-6 flex items-center justify-center text-[#FF6B00]">
                               <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                            </div>
                            Copiar link
                         </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
             </div>
          </div>

          {/* Botão Final Sutil */}
          <Link
            to={`/${product.slug}`}
            className="px-3 md:px-5 py-1.5 md:py-2 bg-white border border-gray-200 hover:border-[#FDB913] text-slate-700 hover:text-[#FDB913] rounded-full font-bold text-[10px] md:text-xs flex items-center gap-1 md:gap-2 transition-all group/btn shadow-sm hover:shadow-md"
          >
            Ver promoção <ChevronRight size={14} className="text-[#FDB913] group-hover/btn:translate-x-0.5 transition-transform" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
};

