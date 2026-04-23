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
    <Link to={getProductPath(product)} className="ui-card block group overflow-hidden bg-white hover:border-slate-300 transition-all border-slate-100 rounded-lg p-6">
      <div className="flex flex-col md:flex-row h-full gap-8">
        {/* IMAGE AREA */}
        <div className="md:w-1/2 aspect-square bg-white rounded-md p-6 flex items-center justify-center overflow-hidden border border-slate-50">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-105"
            loading="eager"
          />
        </div>

        {/* CONTENT AREA */}
        <div className="md:w-1/2 flex flex-col justify-between py-2">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 bg-indigo-600 text-white text-[9px] font-bold uppercase tracking-widest rounded shadow-lg shadow-indigo-600/20">OFERTA ELITE</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{product.platform}</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-slate-900 group-hover:text-slate-700 transition-colors leading-tight tracking-tight">
              {product.name}
            </h3>
          </div>

          <div className="mt-8">
            <div className="space-y-1 mb-8">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Preço de Hoje</span>
              <div className="flex items-baseline gap-1">
                <span className="text-sm font-bold text-slate-500">R$</span>
                <span className="text-4xl md:text-5xl font-black text-slate-900 tracking-tight">{formatPrice(product.price)}</span>
              </div>
            </div>
            <div className="w-full h-12 bg-indigo-600 text-white flex items-center justify-center rounded-md text-[11px] font-bold uppercase tracking-widest hover:bg-indigo-700 hover:shadow-xl hover:shadow-indigo-600/20 transition-all">
              Acessar Oferta Agora
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
});

const QuickDealCard = memo(function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="ui-card flex items-center gap-4 p-3 hover:border-slate-300 group transition-all rounded-lg border-slate-100 bg-white">
      <div className="w-20 h-20 shrink-0 bg-white rounded-md p-2 flex items-center justify-center overflow-hidden border border-slate-50">
        <img src={resolveImageUrl(product.image_url)} alt={product.name} className="h-full w-full object-contain" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-[13px] font-bold text-slate-900 line-clamp-1 group-hover:text-slate-700 transition-colors">{product.name}</h3>
        <div className="flex items-center justify-between">
          <div className="text-lg font-black text-slate-900 tracking-tight">R$ {formatPrice(product.price)}</div>
          <div className="w-7 h-7 rounded bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-slate-900 group-hover:text-white transition-all">
            <ArrowRight size={14} />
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
    const blacklistedTerms = ['suporte', 'capa', 'pelicula', 'cabo', 'carregador', 'fone de ouvido', 'adaptador', 'correia', 'extensor', 'suporte articulado', 'suporte automotivo', 'mesa', 'estante'];
    
    const eligible = visibleProducts.filter(p => {
      const lowerName = p.name.toLowerCase();
      const hasBlacklisted = blacklistedTerms.some(term => lowerName.includes(term));
      if (hasBlacklisted) return false;
      if (p.name.length > 95) return false;
      return true;
    });

    return [...eligible].sort((a, b) => {
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      const scoreA = (eliteBrands.some(brand => nameA.includes(brand)) ? 1000 : 0) + (a.name.length < 60 ? 300 : 0);
      const scoreB = (eliteBrands.some(brand => nameB.includes(brand)) ? 1000 : 0) + (b.name.length < 60 ? 300 : 0);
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
    <div className="w-full space-y-20 px-4 md:px-0 py-8 md:py-0">
      {showHero && (
        <section className="animate-fade-in">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center text-white">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight uppercase">Destaques</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Seleção premium do dia</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_400px] gap-8">
            {loading ? (
              <div className="h-[460px] bg-slate-50 rounded-lg animate-pulse border border-slate-100" />
            ) : spotlight ? (
              <SpotlightDealCard product={spotlight} />
            ) : null}

            <div className="space-y-4">
              <div className="grid gap-3">
                {loading ? (
                  [0, 1, 2].map(i => <div key={i} className="h-28 bg-slate-50 rounded-lg animate-pulse border border-slate-100" />)
                ) : quickPicks.map(p => (
                  <QuickDealCard key={p.id} product={p} />
                ))}
              </div>

              {/* TELEGRAM CALLOUT */}
              <a 
                href="https://t.me/redebrasilofertas" 
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-gradient-to-br from-slate-900 to-slate-800 rounded-lg p-5 flex items-center gap-4 group hover:to-slate-700 transition-all shadow-xl shadow-slate-900/10 border border-slate-700/50"
              >
                <div className="w-10 h-10 shrink-0 bg-[#0088cc] text-white rounded flex items-center justify-center shadow-lg shadow-blue-500/20">
                  <MessageCircle size={20} />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-white uppercase tracking-widest">Canal VIP Telegram</div>
                  <div className="text-[10px] text-indigo-400 font-bold uppercase tracking-tighter mt-0.5">Alertas imediatos 24/7</div>
                </div>
                <div className="ml-auto w-8 h-8 rounded bg-white/10 flex items-center justify-center text-white transition-transform group-hover:translate-x-1">
                   <ArrowRight size={14} />
                </div>
              </a>
            </div>
          </div>
        </section>
      )}

      {showFeed && (
        <section className="space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 border-b border-slate-100 pb-10">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 border border-indigo-100 shadow-sm">
                  <ShoppingBag size={20} />
                </div>
                <h2 className="text-2xl md:text-4xl font-black text-slate-900 tracking-tight uppercase">
                  {isSearchMode ? `BUSCA: ${searchQuery}` : 'VITRINE DE OFERTAS'}
                </h2>
              </div>
              <p className="text-slate-400 text-sm font-bold uppercase tracking-widest">A curadoria mais premiada de economia real</p>
            </div>

            <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-md border border-slate-100">
              <button
                onClick={() => setFeedMode('offers')}
                className={`px-6 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${feedMode === 'offers' ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'text-slate-400 hover:text-slate-600'}`}
              >
                Ofertas
              </button>
              <button
                onClick={() => setFeedMode('coupons')}
                className={`px-6 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${feedMode === 'coupons' ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'text-slate-400 hover:text-slate-600'}`}
              >
                Cupons
              </button>
            </div>
          </div>

          <div className="space-y-10">
            {feedMode === 'coupons' ? (
              <div className="grid gap-4">
                {feedCoupons.map(coupon => <CouponCard key={coupon.id} coupon={coupon} />)}
              </div>
            ) : (
              <div className="grid gap-6">
                {loading ? (
                  [0, 1, 2, 3].map(i => <div key={i} className="h-44 bg-slate-50 rounded-lg animate-pulse border border-slate-100" />)
                ) : (
                  feedProducts.map(p => <ProductListCard key={p.id} product={p} />)
                )}
              </div>
            )}
            
            <div ref={loadMoreRef} className="py-20 flex justify-center">
              {loadingMore && <LoaderCircle className="animate-spin text-slate-400" size={32} />}
            </div>
          </div>
        </section>
      )}
    </div>
  );
});
