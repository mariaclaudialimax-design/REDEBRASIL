import React, { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '@/src/types';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, ChevronRight, Share2 } from 'lucide-react';
import { resolveImageUrl } from '@/src/lib/imageUrl';

interface ProductListCardProps {
  product: Product;
  ctaLabel?: string;
}

const fallbackImage =
  'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';

export const ProductListCard: React.FC<ProductListCardProps> = memo(function ProductListCard({
  product,
  ctaLabel = 'Ver oferta',
}: ProductListCardProps) {
  const [showShareMenu, setShowShareMenu] = useState(false);
  const productPath = `/${product.slug || product.id}`;

  const whole = Math.floor(product.price || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cents = Math.round(((product.price || 0) % 1) * 100)
    .toString()
    .padStart(2, '0');

  const shareUrl = `${window.location.origin}/r/s${product.id.slice(0, 10)}`;
  const imageUrl = resolveImageUrl(product.image_url) || fallbackImage;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="ui-card group w-full p-3 md:p-4"
    >
      <div className="flex items-center gap-3 md:gap-4">
        <Link
          to={productPath}
          className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white md:h-24 md:w-24"
        >
          <img
            src={imageUrl}
            alt={product.name}
            className="h-full w-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
            decoding="async"
            fetchPriority="low"
            sizes="(max-width: 768px) 80px, 96px"
            onError={(e) => {
              (e.target as HTMLImageElement).src = fallbackImage;
            }}
          />
        </Link>

        <div className="min-w-0 flex-1">
          <Link to={productPath} className="block">
            <h3 className="line-clamp-2 capitalize text-[14px] font-semibold leading-tight text-slate-900 transition-colors group-hover:text-slate-700 md:text-[15px]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="flex items-end gap-0.5 text-slate-900">
              <span className="text-[11px] font-semibold">R$</span>
              <span className="text-[28px] font-semibold leading-none tracking-tight md:text-[30px]">
                {whole}
              </span>
              <span className="pb-0.5 text-[12px] font-semibold">,{cents}</span>
            </div>
          </div>

          <div className="mt-1.5 flex items-center gap-1 text-[11px] md:text-xs">
            <span className="text-slate-500">Vendido por</span>
            <span className="inline-flex items-center gap-1 font-semibold capitalize text-slate-800">
              {product.platform}
              <CheckCircle2 size={12} className="text-blue-500" />
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#efebe2] pt-3">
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
          to={productPath}
          className="ui-btn-primary flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]"
        >
          <span className="leading-none">{ctaLabel}</span>
          <ChevronRight size={14} className="block shrink-0" />
        </Link>
      </div>
    </motion.div>
  );
});
