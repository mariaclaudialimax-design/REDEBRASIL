import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { motion } from 'motion/react';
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
      className="group"
    >
      <Link
        to={getProductPath(product)}
        className="ui-card flex flex-col sm:flex-row items-center gap-6 p-4 sm:p-5 bg-white hover:border-blue-300 transition-all"
        onClick={() => trackEvent('click_product', { product_id: product.id, element: 'card' })}
      >
        {/* Product Image */}
        <div className="w-full sm:w-40 h-40 shrink-0 bg-white rounded-lg p-2 flex items-center justify-center overflow-hidden border border-gray-50">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-300"
            loading={prioritizeImage ? 'eager' : 'lazy'}
          />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 w-full space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{product.platform}</span>
            {product.coupon_code && (
              <span className="px-2 py-0.5 bg-green-50 text-green-700 text-[10px] font-bold rounded border border-green-200">
                CUPOM: {product.coupon_code}
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-gray-900 line-clamp-2 leading-tight group-hover:text-blue-600 transition-colors">
            {product.name}
          </h3>

          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              {product.old_price && product.old_price > 0 && (
                <span className="text-xs text-gray-400 line-through">
                  De R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              )}
              <div className="flex items-baseline gap-1">
                <span className="text-xs font-bold text-gray-400">R$</span>
                <span className="text-2xl font-black text-[#2563eb] tracking-tight">
                  {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div 
                className="hidden sm:flex h-10 px-6 items-center justify-center rounded-md bg-[#f97316] text-white text-xs font-bold hover:bg-[#ea580c] transition-all shadow-md"
              >
                IR PARA A LOJA
              </div>
              <div className="flex sm:hidden h-10 px-4 items-center justify-center rounded-md bg-[#2563eb] text-white text-xs font-bold">
                OFERTA
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
});
