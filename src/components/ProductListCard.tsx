import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { motion } from 'motion/react';
import { Share2, ShoppingCart, ArrowRight } from 'lucide-react';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { trackEvent } from '@/src/lib/tracking';

interface ProductListCardProps {
  product: Product;
  prioritizeImage?: boolean;
  hideShare?: boolean;
}

const fallbackImage = 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';

export const ProductListCard: React.FC<ProductListCardProps> = memo(function ProductListCard({
  product,
  prioritizeImage = false,
  hideShare = false,
}: ProductListCardProps) {
  const basePath = `/${product.slug || product.id}`;
  const productPath = product.slug ? `${basePath}?pid=${encodeURIComponent(product.id)}` : basePath;

  const whole = Math.floor(product.price || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cents = Math.round(((product.price || 0) % 1) * 100).toString().padStart(2, '0');

  const shareUrl = `${window.location.origin}/r/s${String(product.id || '').slice(0, 10)}`;
  const imageUrl = resolveImageUrl(product.image_url) || fallbackImage;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="ui-card group w-full bg-white border border-gray-100 rounded-[24px] hover:shadow-xl hover:shadow-gray-200/40 transition-all p-4 md:p-5"
    >
      <div className="flex flex-row gap-4 md:gap-6 items-center">
        {/* IMAGE */}
        <Link
          to={productPath}
          className="relative flex h-24 w-24 md:h-36 md:w-36 shrink-0 items-center justify-center bg-gray-50 rounded-2xl overflow-hidden p-3"
          onClick={() => trackEvent('click_product', { product_id: product.id, element: 'image' })}
        >
          <img
            src={imageUrl}
            alt={product.name}
            className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-110"
            loading={prioritizeImage ? 'eager' : 'lazy'}
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              if (target.src !== fallbackImage) {
                target.src = fallbackImage;
              }
            }}
          />
        </Link>

        {/* CONTENT */}
        <div className="flex-1 min-w-0 space-y-2 md:space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">Oferta</span>
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">{product.platform}</span>
          </div>

          <Link to={productPath} className="block" onClick={() => trackEvent('click_product', { product_id: product.id, element: 'title' })}>
            <h3 className="text-sm md:text-lg font-semibold text-gray-900 line-clamp-2 leading-tight group-hover:text-blue-600 transition-colors">
              {product.name}
            </h3>
          </Link>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
            <div className="flex flex-col">
              <div className="flex items-baseline gap-1">
                <span className="text-sm font-medium text-blue-600">R$</span>
                <span className="text-2xl md:text-3xl font-semibold text-gray-900 tracking-tighter">
                  {whole}<span className="text-lg opacity-30">,{cents}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
               {!hideShare && (
                <button 
                  onClick={(e) => {
                    e.preventDefault();
                    navigator.clipboard.writeText(shareUrl);
                    alert('Link copiado!');
                  }}
                  className="w-10 h-10 flex items-center justify-center bg-gray-50 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-all shrink-0"
                >
                  <Share2 size={18} />
                </button>
               )}
              <Link
                to={`/r/${product.id}`}
                className="ui-btn-primary flex-1 md:flex-none h-11 px-6 rounded-full text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 whitespace-nowrap"
                onClick={() => {
                  trackEvent('begin_checkout', { product_id: product.id, value: product.price, element: 'list_cta' });
                }}
              >
                Ir para a Loja <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
});
