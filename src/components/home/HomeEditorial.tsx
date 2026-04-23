import React, { memo, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LoaderCircle, Sparkles, MessageCircle, ShoppingBag } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { CouponCard } from '@/src/components/CouponCard';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';

interface HomeEditorialProps {
  products: Product[];
  loading: boolean;
  loadingMore: boolean;
  feedPage: number;
  searchQuery: string;
  featuredCoupons: any[];
  coupons: any[];
  availablePlatforms: { name: string; icon: string }[];
  selectedPlatform?: string | null;
  onPlatformSelect?: (platform: string | null) => void;
  loadMoreRef: React.RefCallback<Element>;
  renderMode?: 'full' | 'hero' | 'feed';
}

const money = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPrice(price: number | null | undefined) {
  return money.format(price || 0);
}

function getProductPath(product: Product) {
  const basePath = `/${product.slug || product.id}`;
  return product.slug ? `${basePath}?pid=${encodeURIComponent(product.id)}` : basePath;
}

const SpotlightDealCard = memo(function SpotlightDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="border border-gray-200 flex flex-col md:flex-row gap-6 p-4 md:p-6 bg-white rounded-lg shadow-sm">
      <div className="w-full md:w-1/2 aspect-square bg-white flex items-center justify-center p-4">
        <img
          src={resolveImageUrl(product.image_url)}
          alt={product.name}
          className="h-full w-full object-contain"
        />
      </div>
      <div className="w-full md:w-1/2 flex flex-col justify-center space-y-4">
        <div className="flex items-center gap-2">
          <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase">Oferta do Dia</span>
          <span className="text-xs text-gray-400 font-bold uppercase">{product.platform}</span>
        </div>
        <h3 className="text-xl md:text-2xl font-bold text-gray-900 leading-tight">
          {product.name}
        </h3>
        <div className="flex flex-col">
          <span className="text-sm text-gray-400 font-medium">Por apenas:</span>
          <span className="text-3xl md:text-4xl font-black text-blue-600">R$ {formatPrice(product.price)}</span>
        </div>
        <div className="bg-orange-500 text-white font-bold w-full text-center py-3 rounded-md uppercase text-sm">
          Ir para a Loja
        </div>
      </div>
    </Link>
  );
});

const QuickDealCard = memo(function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="flex items-center gap-4 p-4 border border-gray-100 bg-white hover:border-blue-300 rounded-lg group">
      <div className="w-20 h-20 shrink-0 bg-white flex items-center justify-center p-1">
        <img src={resolveImageUrl(product.image_url)} alt={product.name} className="h-full w-full object-contain" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-sm font-bold text-gray-800 line-clamp-1 group-hover:text-blue-600">{product.name}</h3>
        <div className="text-lg font-black text-gray-900">R$ {formatPrice(product.price)}</div>
      </div>
    </Link>
  );
});

export const HomeEditorial = memo(function HomeEditorial({
  products,
  loading,
  searchQuery,
  coupons,
  loadMoreRef,
  loadingMore,
  renderMode = 'full',
}: HomeEditorialProps) {
  const [feedMode, setFeedMode] = useState<'offers' | 'coupons'>('offers');
  const isSearchMode = Boolean(searchQuery.trim());

  const visibleProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return products;
    return products.filter((p) => [p.name, p.platform].some(s => s?.toLowerCase().includes(query)));
  }, [products, searchQuery]);

  const spotlight = useMemo(() => visibleProducts[0], [visibleProducts]);
  const quickPicks = useMemo(() => visibleProducts.slice(1, 4), [visibleProducts]);
  const heroUsedIds = useMemo(() => new Set([spotlight, ...quickPicks].filter(Boolean).map(p => p.id)), [spotlight, quickPicks]);

  const feedProducts = useMemo(() => {
    return visibleProducts.filter(p => !heroUsedIds.has(p.id));
  }, [visibleProducts, heroUsedIds]);

  const feedCoupons = useMemo(() => {
    return Array.isArray(coupons) ? coupons : [];
  }, [coupons]);

  const showHero = renderMode !== 'feed' && !isSearchMode;
  const showFeed = renderMode !== 'hero';

  return (
    <div className="w-full space-y-8">
      {showHero && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="text-orange-500" size={18} />
            <h2 className="text-lg font-bold text-gray-900 uppercase">Destaques</h2>
          </div>

          <div className="grid lg:grid-cols-[1fr_400px] gap-6">
            {loading ? (
              <div className="h-[300px] bg-white border border-gray-100 animate-pulse rounded-lg" />
            ) : spotlight ? (
              <SpotlightDealCard product={spotlight} />
            ) : null}

            <div className="space-y-3">
                {loading ? (
                  [0, 1, 2].map(i => <div key={i} className="h-24 bg-white border border-gray-100 animate-pulse rounded-lg" />)
                ) : quickPicks.map(p => (
                  <QuickDealCard key={p.id} product={p} />
                ))}

                {/* WHATSAPP CALLOUT */}
                <button 
                  onClick={() => openWhatsappGroupDirect()}
                  className="w-full p-5 bg-green-600 text-white rounded-lg flex items-center gap-4 hover:bg-green-700 transition-colors shadow-sm"
                >
                  <MessageCircle size={28} />
                  <div className="text-left">
                    <div className="text-xs font-bold uppercase">Grupo VIP WhatsApp</div>
                    <div className="text-xs opacity-90">Receba ofertas no celular</div>
                  </div>
                  <ArrowRight size={18} className="ml-auto" />
                </button>
            </div>
          </div>
        </section>
      )}

      {showFeed && (
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="text-blue-600" size={20} />
              <h2 className="text-xl font-bold text-gray-900 uppercase">Todas as Ofertas</h2>
            </div>

            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-md">
              <button
                onClick={() => setFeedMode('offers')}
                className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all ${feedMode === 'offers' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Ofertas
              </button>
              <button
                onClick={() => setFeedMode('coupons')}
                className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all ${feedMode === 'coupons' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Cupons
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {feedMode === 'coupons' ? (
              <div className="grid gap-4">
                {feedCoupons.map(coupon => <CouponCard key={coupon.id} coupon={coupon} />)}
              </div>
            ) : (
              <div className="grid gap-4">
                {loading ? (
                  [0, 1, 2, 3].map(i => <div key={i} className="h-40 bg-white border border-gray-100 animate-pulse rounded-lg" />)
                ) : (
                  feedProducts.map(p => <ProductListCard key={p.id} product={p} />)
                )}
              </div>
            )}
            
            <div ref={loadMoreRef} className="py-12 flex justify-center">
              {loadingMore && <LoaderCircle className="animate-spin text-blue-600" size={32} />}
            </div>
          </div>
        </section>
      )}
    </div>
  );
});
