import React, { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, ChevronRight, Share2 } from 'lucide-react';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { trackEvent } from '@/src/lib/tracking';
import { getCategorySlug, getDisplayCategory } from '@/src/lib/categories';


interface ProductListCardProps {
  product: Product;
  ctaLabel?: string;
  prioritizeImage?: boolean;
}

const fallbackImage =
  'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';

export const ProductListCard: React.FC<ProductListCardProps> = memo(function ProductListCard({
  product,
  ctaLabel = 'Ver oferta',
  prioritizeImage = false,
}: ProductListCardProps) {
  const [showShareMenu, setShowShareMenu] = useState(false);
  const basePath = `/${product.slug || product.id}`;
  const productPath = product.slug ? `${basePath}?pid=${encodeURIComponent(product.id)}` : basePath;

  const whole = Math.floor(product.price || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cents = Math.round(((product.price || 0) % 1) * 100)
    .toString()
    .padStart(2, '0');

  const shareUrl = `${window.location.origin}/r/s${String(product.id || '').slice(0, 10)}`;
  const imageUrl = resolveImageUrl(product.image_url) || fallbackImage;
  const displayCategory = getDisplayCategory(product.category);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="ui-card group w-full p-4 md:p-5 rounded-none md:rounded-[14px] shadow-sm transition-all hover:shadow-md"
    >
      <div className="flex items-center gap-3 md:gap-5">
        <Link
          to={productPath}
          className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white md:h-28 md:w-28"
        >
          <img
            src={imageUrl}
            alt={product.name}
            className="h-full w-full object-contain p-1 transition-transform duration-500 group-hover:scale-110"
            loading={prioritizeImage ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={prioritizeImage ? 'high' : 'low'}
            sizes="(max-width: 768px) 80px, 112px"
            onError={(e) => {
              (e.target as HTMLImageElement).src = fallbackImage;
            }}
          />
        </Link>

        <div className="min-w-0 flex-1">
          <Link to={productPath} className="block" onClick={() => trackEvent('click_product', { product_id: product.id })}>
            <h3 className="line-clamp-2 capitalize text-[14px] font-semibold leading-tight text-slate-900 transition-colors group-hover:text-blue-600 md:text-[17px]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="flex items-end gap-0.5 text-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 mb-0.5">R$</span>
              <span className="text-[28px] font-bold leading-none tracking-tight md:text-[32px]">
                {whole}
              </span>
              <span className="pb-0.5 text-[12px] font-bold">,{cents}</span>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] md:text-sm">
            <span className="text-slate-500 font-medium">Vendido por</span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold capitalize text-[10px] ${
              product.platform?.toLowerCase().includes('kabum') ? 'bg-orange-50 text-orange-600' :
              product.platform?.toLowerCase().includes('amazon') ? 'bg-slate-100 text-slate-800' :
              product.platform?.toLowerCase().includes('magalu') ? 'bg-blue-50 text-blue-600' :
              product.platform?.toLowerCase().includes('shopee') ? 'bg-orange-600 text-white' :
              'bg-white border border-slate-100 text-slate-600 shadow-sm'
            }`}>
              {product.platform}
              {product.platform?.toLowerCase().includes('kabum') ? null : <CheckCircle2 size={11} />}
            </span>
          </div>

          {displayCategory ? (
            <div className="mt-2">
              <Link
                to={`/categoria/${getCategorySlug(displayCategory)}`}
                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600 hover:bg-slate-50"
              >
                {displayCategory}
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-50 pt-3">
        <div className="relative">
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShowShareMenu((prev) => !prev);
            }}
            className="ui-chip h-8 w-8 rounded-md p-0 hover:bg-[#f8f6f1]"
            aria-label="Compartilhar oferta"
          >
            <Share2 size={14} />
          </button>

          <AnimatePresence>
            {showShareMenu && (
              <>
                <div className="fixed inset-0 z-[60]" onClick={() => setShowShareMenu(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  className="absolute bottom-full left-0 z-[70] mb-2 w-44 rounded-md border border-[#ece8df] bg-white p-1 shadow-sm"
                >
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const text = `Oferta: ${product.name}\nR$ ${(product.price || 0).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                      })}\n${shareUrl}`;
                      window.open(
                        `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`,
                        '_blank'
                      );
                      setShowShareMenu(false);
                    }}
                    className="w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-[#f8f6f1]"
                  >
                    WhatsApp
                  </button>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      navigator.clipboard.writeText(shareUrl);
                      setShowShareMenu(false);
                    }}
                    className="mt-1 w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-[#f8f6f1]"
                  >
                    Copiar link
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <Link
          to={productPath} onClick={() => trackEvent('click_product', { product_id: product.id, element: 'cta' })}

          className="ui-btn-primary flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]"
        >
          <span className="leading-none">{ctaLabel}</span>
          <ChevronRight size={14} className="block shrink-0" />
        </Link>
      </div>
    </motion.div>
  );
});
