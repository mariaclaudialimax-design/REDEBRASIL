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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Link
        to={getProductPath(product)}
        className="ui-card flex flex-col sm:flex-row items-center gap-4 p-4 sm:p-5 hover:border-slate-200 group bg-white border border-slate-100 rounded-lg transition-all"
        onClick={() => trackEvent('click_product', { product_id: product.id, element: 'card' })}
      >
        {/* Product Image */}
        <div className="w-full sm:w-40 h-40 shrink-0 bg-white rounded-lg p-4 flex items-center justify-center overflow-hidden border border-slate-50">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-500"
            loading={prioritizeImage ? 'eager' : 'lazy'}
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              const fallback = 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';
              if (target.src !== fallback) {
                target.src = fallback;
              }
            }}
          />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 w-full space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{product.platform}</span>
            {product.coupon_code && (
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[9px] font-bold rounded uppercase border border-emerald-100">
                Cupom: {product.coupon_code}
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-slate-900 line-clamp-2 leading-tight group-hover:text-slate-700 transition-colors">
            {product.name}
          </h3>

          <div className="flex items-end justify-between gap-4">
            <div className="space-y-0.5">
              {product.old_price && product.old_price > 0 && (
                <span className="text-xs text-slate-400 line-through">
                  R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              )}
              <div className="flex items-baseline gap-1">
                <span className="text-xs font-semibold text-slate-500">R$</span>
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div 
                className="hidden sm:flex h-10 px-5 items-center justify-center rounded bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-widest border border-slate-100 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 group-hover:shadow-lg group-hover:shadow-indigo-600/20 transition-all"
              >
                Detalhes
              </div>
              <div className="flex sm:hidden h-10 px-4 items-center justify-center rounded bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-widest shadow-lg shadow-indigo-600/20">
                Oferta
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
});
