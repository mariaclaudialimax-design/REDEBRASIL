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

  const discount = product.old_price > product.price 
    ? Math.round((1 - product.price / product.old_price) * 100) 
    : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      className="bg-white rounded-3xl p-4 md:p-6 shadow-sm border border-gray-100 hover:shadow-xl hover:shadow-yellow-100/50 transition-all flex gap-4 md:gap-8 group relative"
    >
      {/* Image Section */}
      <Link to={`/produto/${product.slug}`} className="shrink-0 w-24 h-24 md:w-40 md:h-40 bg-gray-50 rounded-2xl overflow-hidden relative">
        <img
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
          referrerPolicy="no-referrer"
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
              <span className="text-[10px] font-black uppercase tracking-widest text-primary-dark bg-primary/10 px-2 py-0.5 rounded-full">
                {product.platform}
              </span>
              <span className="flex items-center gap-1 text-[10px] text-gray-400 font-bold uppercase tracking-tighter">
                <Clock size={12} /> 12h atrás
              </span>
            </div>
          </div>
          
          <Link to={`/produto/${product.slug}`} className="block mb-2">
            <h2 className="text-base md:text-xl font-bold text-gray-900 line-clamp-2 group-hover:text-primary-dark transition-colors leading-tight">
              {product.name}
            </h2>
          </Link>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 mt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-xl md:text-3xl font-black text-gray-900">
              R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            {product.old_price > product.price && (
              <span className="text-xs md:text-sm text-gray-400 line-through font-medium">
                R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 md:gap-6">
            <button 
              onClick={toggleSave}
              disabled={loading}
              className={`flex items-center gap-1 font-bold text-xs transition-colors p-2 rounded-xl border-2 ${
                isSaved 
                  ? 'bg-orange-50 border-orange-200 text-orange-600' 
                  : 'bg-gray-50 border-gray-100 text-gray-400 hover:border-orange-200 hover:text-orange-500'
              }`}
            >
              {isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
              <span className="hidden md:inline">{isSaved ? 'Salva' : 'Salvar'}</span>
            </button>
            <div className="flex items-center gap-1 text-gray-400 font-bold text-xs hover:text-primary-dark transition-colors cursor-pointer">
              <MessageSquare size={16} /> 12
            </div>
            <div className="flex items-center gap-1 text-emerald-500 font-bold text-xs">
              <TrendingUp size={16} /> 1886°
            </div>
            <Link
              to={`/produto/${product.slug}`}
              className="bg-primary hover:bg-primary-dark text-gray-900 px-4 md:px-6 py-2 md:py-3 rounded-xl font-bold text-xs md:text-sm flex items-center gap-2 transition-all shadow-lg shadow-yellow-100 group-hover:shadow-yellow-200"
            >
              Ver promoção <ExternalLink size={14} />
            </Link>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
