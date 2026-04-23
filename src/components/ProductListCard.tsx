import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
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
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white hover:border-blue-300 transition-all shadow-sm">
      <Link
        to={getProductPath(product)}
        className="flex flex-col sm:flex-row items-center gap-4 p-4"
        onClick={() => trackEvent('click_product', { product_id: product.id, element: 'card' })}
      >
        {/* Product Image */}
        <div className="w-full sm:w-32 h-32 shrink-0 bg-white flex items-center justify-center p-1">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain"
            loading={prioritizeImage ? 'eager' : 'lazy'}
          />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase">{product.platform}</span>
            {product.coupon_code && (
              <span className="px-2 py-0.5 bg-green-50 text-green-700 text-[10px] font-bold rounded border border-green-200">
                {product.coupon_code}
              </span>
            )}
          </div>

          <h3 className="text-sm font-bold text-gray-800 line-clamp-2 leading-tight">
            {product.name}
          </h3>

          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              {product.old_price && product.old_price > 0 && (
                <span className="text-[10px] text-gray-400 line-through">
                  R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              )}
              <span className="text-xl font-black text-blue-600">
                R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="bg-orange-500 text-white px-4 py-2 rounded font-bold text-xs uppercase shadow-sm">
              Abrir
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
});
