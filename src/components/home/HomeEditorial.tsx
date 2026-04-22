import React, { memo, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, LoaderCircle, Sparkles, MessageCircle, X, Tag, ShoppingBag, LayoutGrid } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { CouponCard } from '@/src/components/CouponCard';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';
import { BannerRenderer } from '@/src/components/BannerRenderer';
import { trackEvent } from '@/src/lib/tracking';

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
    <Link to={getProductPath(product)} className="ui-card block group overflow-hidden bg-white hover:shadow-xl transition-all border-none rounded-[32px] p-1.5 md:p-2">
      <div className="flex flex-col md:flex-row h-full">
        {/* IMAGE AREA */}
        <div className="md:w-1/2 aspect-square bg-gray-50 rounded-[26px] p-6 md:p-8 flex items-center justify-center overflow-hidden">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-110"
            loading="eager"
          />
        </div>

        {/* CONTENT AREA */}
        <div className="p-5 md:p-8 md:w-1/2 flex flex-col justify-between">
          <div className="space-y-3 md:space-y-4">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-orange-100 text-orange-600 text-[10px] font-black uppercase tracking-widest rounded-full">Oferta do Dia</span>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{product.platform}</span>
            </div>
            <h3 className="text-xl md:text-3xl font-extrabold text-gray-900 group-hover:text-blue-600 transition-colors leading-tight">
              {product.name}
            </h3>
          </div>

          <div className="mt-4 md:mt-8">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Preço Imperdível</span>
            <div className="flex items-baseline gap-1 mb-4 md:mb-6">
              <span className="text-sm font-semibold text-blue-600">R$</span>
              <span className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tighter">{formatPrice(product.price)}</span>
            </div>
            <Link 
              to={`/r/${product.id}`}
              onClick={() => trackEvent('begin_checkout', { product_id: product.id, value: product.price, element: 'hero_spotlight' })}
              className="ui-btn-primary w-full h-12 md:h-14 rounded-2xl text-sm font-semibold"
            >
              Aproveitar agora
            </Link>
          </div>
        </div>
      </div>
    </Link>
  );
});

const QuickDealCard = memo(function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="ui-card flex items-center gap-4 p-4 hover:border-blue-100 group transition-all rounded-2xl border-gray-50">
      <div className="w-20 h-20 shrink-0 bg-gray-50 rounded-xl p-3 flex items-center justify-center overflow-hidden">
        <img src={resolveImageUrl(product.image_url)} alt={product.name} className="h-full w-full object-contain" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-sm font-bold text-gray-900 line-clamp-1 group-hover:text-blue-600 transition-colors">{product.name}</h3>
        <div className="flex items-center justify-between">
          <div className="text-lg font-black text-gray-900">R$ {formatPrice(product.price)}</div>
          <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all">
            <ArrowRight size={16} />
          </div>
        </div>
      </div>
    </Link>
  );
});

export const HomeEditorial = memo(function HomeEditorial({
  products,
  loading,
  searchQuery,
  coupons,
  availablePlatforms,
  selectedPlatform,
  onPlatformSelect,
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

  const eliteProducts = useMemo(() => {
    const eliteBrands = ['samsung', 'apple', 'tcl', 'lg', 'sony', 'iphone', 'galaxy', 'macbook', 'dell', 'lenovo', 'philips', 'motorola', 'xiaomi', 'asus', 'acer', 'hp', 'playstation', 'xbox', 'nintendo'];
    const eliteCategories = ['celular', 'smartphone', 'televisao', 'tv', 'notebook', 'laptop', 'tablet', 'console', 'videogame'];
    const blacklistedTerms = ['suporte', 'capa', 'pelicula', 'cabo', 'carregador', 'fone de ouvido', 'adaptador', 'correia', 'extensor', 'suporte articulado', 'suporte automotivo', 'mesa', 'estante'];
    
    // HARD FILTER: Remove generic accessories and long titles from Hero eligibility
    const eligible = visibleProducts.filter(p => {
      const lowerName = p.name.toLowerCase();
      
      // 1. Must not contain blacklisted terms
      const hasBlacklisted = blacklistedTerms.some(term => lowerName.includes(term));
      if (hasBlacklisted) return false;
      
      // 2. Title must not be too long (User wants short titles for UI)
      if (p.name.length > 95) return false;
      
      return true;
    });

    // Sort eligible products by "Eliteness" (Brand match + Short Title)
    return [...eligible].sort((a, b) => {
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      const catA = (a.category || '').toLowerCase();
      const catB = (b.category || '').toLowerCase();
      
      const scoreA = (eliteBrands.some(brand => nameA.includes(brand)) ? 1000 : 0) + 
                     (eliteCategories.some(cat => catA.includes(cat) || nameA.includes(cat)) ? 500 : 0) +
                     (a.name.length < 60 ? 300 : 0);
      
      const scoreB = (eliteBrands.some(brand => nameB.includes(brand)) ? 1000 : 0) + 
                     (eliteCategories.some(cat => catB.includes(cat) || nameB.includes(cat)) ? 500 : 0) +
                     (b.name.length < 60 ? 300 : 0);
      
      return scoreB - scoreA;
    });
  }, [visibleProducts]);

  const spotlight = useMemo(() => eliteProducts[0], [eliteProducts]);
  const quickPicks = useMemo(() => eliteProducts.slice(1, 4), [eliteProducts]);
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
    <div className="w-full space-y-16 px-4 md:px-0 py-8 md:py-0">
      {showHero && (
        <section className="animate-fade-in">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-orange-100 flex items-center justify-center text-orange-600">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">Novas Ofertas</h2>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Atualizado em tempo real</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_400px] gap-8">
            {loading ? (
              <div className="h-[500px] bg-gray-100 rounded-[32px] animate-pulse" />
            ) : spotlight ? (
              <SpotlightDealCard product={spotlight} />
            ) : null}

            <div className="space-y-6">
              <div className="grid gap-4">
                {loading ? (
                  [0, 1, 2].map(i => <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />)
                ) : quickPicks.map(p => (
                  <QuickDealCard key={p.id} product={p} />
                ))}
              </div>

              {/* TELEGRAM CALLOUT */}
              <a 
                href="https://t.me/redebrasilofertas" 
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-blue-50 rounded-[24px] p-6 flex items-center gap-4 group hover:bg-blue-100 transition-all border border-blue-100"
              >
                <div className="w-12 h-12 shrink-0 bg-[#0088cc] text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
                </div>
                <div className="text-left">
                  <div className="text-sm font-semibold text-gray-900">Canal no Telegram</div>
                  <div className="text-xs text-blue-600 font-medium mt-0.5">Alertas de promoções 24h</div>
                </div>
                <div className="ml-auto w-8 h-8 rounded-full bg-white flex items-center justify-center text-blue-500 shadow-sm">
                   <ArrowRight size={14} />
                </div>
              </a>
            </div>
          </div>

          {/* MOBILE BANNER SLOT - Post Hero */}
          <div className="mt-8 md:hidden">
            <BannerRenderer 
              position="mobile_hero_bottom" 
              className="aspect-[21/9] rounded-2xl overflow-hidden shadow-sm border border-gray-100" 
            />
            {/* Fallback internal banner if no dynamic banner is found */}
            <div className="hidden only:block">
              <a href="https://amzn.to/4cilmUC" target="_blank" rel="noopener noreferrer">
                <img 
                   src="https://img.redebrasilofertas.com.br/banners/1775111340019_r6dqab_bqg2gapxenlndc7zroho7o63xq.webp" 
                   alt="Amazon Prime" 
                   className="w-full h-full object-cover rounded-2xl"
                />
              </a>
            </div>
          </div>
        </section>
      )}

      {showFeed && (
        <section className="space-y-6 md:space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 md:gap-8 border-b border-gray-100 pb-6 md:pb-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <ShoppingBag size={24} className="text-blue-600" />
                <h2 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight">
                  {isSearchMode ? `Resultados: ${searchQuery}` : 'Explore as Ofertas'}
                </h2>
              </div>
              <p className="text-gray-400 text-sm font-medium">Os preços mais baixos encontrados pela nossa comunidade</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-gray-100 p-1 rounded-full flex gap-1">
                <button
                  onClick={() => setFeedMode('offers')}
                  className={`px-6 py-2.5 rounded-full text-xs font-bold transition-all ${feedMode === 'offers' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  Ofertas
                </button>
                <button
                  onClick={() => setFeedMode('coupons')}
                  className={`px-6 py-2.5 rounded-full text-xs font-bold transition-all ${feedMode === 'coupons' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  Cupons
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-6">
            {feedMode === 'coupons' ? (
              <div className="grid gap-4">
                {feedCoupons.map(coupon => <CouponCard key={coupon.id} coupon={coupon} />)}
              </div>
            ) : (
              <div className="grid gap-3 md:gap-6">
                {loading ? (
                  [0, 1, 2, 3].map(i => <div key={i} className="h-44 bg-gray-100 rounded-2xl animate-pulse" />)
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
