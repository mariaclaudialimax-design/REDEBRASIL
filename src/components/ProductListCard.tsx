import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { trackEvent } from '@/src/lib/tracking';

interface ProductListCardProps {
  product: Product;
  prioritizeImage?: boolean;
}

function getProductPath(product: Product) {
  const basePath = `/${product.slug || product.id}`;
  return product.slug ? `${basePath}?pid=${encodeURIComponent(product.id)}` : basePath;
}

export const ProductListCard: React.FC<ProductListCardProps> = memo(function ProductListCard({
  product,
  prioritizeImage = false,
}: ProductListCardProps) {
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="group"
    >
      <Link
        to={getProductPath(product)}
        className="ui-card flex flex-col sm:flex-row items-center gap-8 p-6 sm:p-8 bg-white"
        onClick={() => trackEvent('click_product', { product_id: product.id, element: 'card' })}
      >
        {/* Product Image - Prestige Style */}
        <div className="w-full sm:w-48 h-48 shrink-0 bg-white flex items-center justify-center overflow-hidden">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain grayscale-[0.2] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700"
            loading={prioritizeImage ? 'eager' : 'lazy'}
          />
        </div>

        {/* Content - Prestige Editorial */}
        <div className="flex-1 min-w-0 w-full flex flex-col justify-between self-stretch py-2">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">{product.platform}</span>
              {product.coupon_code && (
                <span className="px-2 py-0.5 bg-black text-white text-[8px] font-bold uppercase tracking-widest">
                  CODE: {product.coupon_code}
                </span>
              )}
            </div>

            <h3 className="text-xl font-black text-black uppercase leading-tight tracking-tight line-clamp-2">
              {product.name}
            </h3>
          </div>

          <div className="flex items-end justify-between mt-6">
            <div className="space-y-1">
              {product.old_price && product.old_price > 0 && (
                <span className="text-[10px] font-bold text-slate-300 line-through tracking-widest">
                  DE R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              )}
              <div className="flex items-baseline gap-1">
                <span className="text-xs font-bold text-black/40">R$</span>
                <span className="text-3xl font-black text-black tracking-tighter">
                  {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div 
                className="hidden sm:flex h-12 px-6 items-center justify-center bg-black text-white text-[10px] font-bold uppercase tracking-[0.2em] group-hover:bg-amber-800 transition-all shadow-xl shadow-black/5"
              >
                Detalhes
              </div>
              <div className="sm:hidden w-12 h-12 flex items-center justify-center bg-black text-white">
                <ArrowRight size={18} />
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
});
