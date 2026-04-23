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
    <Link to={getProductPath(product)} className="ui-card block group overflow-hidden bg-white p-8 md:p-12 relative">
      <div className="flex flex-col lg:flex-row gap-12 items-center">
        {/* CONTENT AREA - Prestige Editorial */}
        <div className="lg:w-1/2 flex flex-col justify-center order-2 lg:order-1">
          <div className="space-y-8">
            <div className="flex items-center gap-4">
              <span className="w-12 h-0.5 bg-amber-800" />
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-[0.4em]">Elite Pick</span>
            </div>
            
            <h3 className="text-4xl md:text-6xl font-black text-black uppercase leading-[0.9] tracking-tighter">
              {product.name}
            </h3>
            
            <div className="pt-8">
               <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Preço Exclusivo</div>
               <div className="flex items-baseline gap-2">
                 <span className="text-xl font-bold text-black/30">R$</span>
                 <span className="text-6xl md:text-8xl font-black text-black tracking-tighter">{formatPrice(product.price)}</span>
               </div>
            </div>

            <div className="pt-12">
              <div className="ui-btn-primary h-16 w-full md:w-auto px-12 group-hover:bg-amber-900 transition-all">
                Explorar Oferta
              </div>
            </div>
          </div>
        </div>

        {/* IMAGE AREA */}
        <div className="lg:w-1/2 aspect-square flex items-center justify-center order-1 lg:order-2">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain transition-transform duration-1000 group-hover:scale-105"
            loading="eager"
          />
        </div>
      </div>
    </Link>
  );
});

const QuickDealCard = memo(function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="flex items-center gap-6 p-6 hover:bg-slate-50 group transition-all">
      <div className="w-24 h-24 shrink-0 bg-white flex items-center justify-center overflow-hidden border border-slate-50">
        <img src={resolveImageUrl(product.image_url)} alt={product.name} className="h-full w-full object-contain group-hover:scale-110 transition-transform duration-500" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="text-[8px] font-bold text-slate-300 uppercase tracking-widest">{product.platform}</div>
        <h3 className="text-sm font-black text-black uppercase line-clamp-1">{product.name}</h3>
        <div className="text-xl font-black text-black tracking-tight">R$ {formatPrice(product.price)}</div>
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
    <div className="w-full space-y-32 px-6 md:px-12 py-12 md:py-20">
      {showHero && (
        <section className="animate-reveal">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-12 mb-16 border-b border-slate-100 pb-12">
            <div className="space-y-4">
               <h2 className="text-[10px] font-bold text-amber-800 uppercase tracking-[0.4em]">Curadoria de Prestígio</h2>
               <h3 className="text-5xl md:text-7xl font-black text-black uppercase leading-none tracking-tighter">O Essencial.</h3>
            </div>
            <div className="max-w-xs text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-relaxed">
              Selecionamos apenas o topo. Sem distrações, apenas as melhores ofertas verificadas de elite.
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_450px] gap-12 items-start">
            {loading ? (
              <div className="aspect-video bg-slate-50 animate-pulse" />
            ) : spotlight ? (
              <SpotlightDealCard product={spotlight} />
            ) : null}

            <div className="divide-y divide-slate-100 border-t border-slate-100">
                {loading ? (
                  [0, 1, 2].map(i => <div key={i} className="h-28 bg-slate-50 animate-pulse" />)
                ) : quickPicks.map(p => (
                  <QuickDealCard key={p.id} product={p} />
                ))}

                {/* WHATSAPP CALLOUT - Prestige Style */}
                <button 
                  onClick={() => openWhatsappGroupDirect()}
                  className="w-full p-8 bg-black text-white flex flex-col gap-4 group hover:bg-amber-900 transition-all"
                >
                  <div className="flex items-center gap-2 text-[8px] font-bold uppercase tracking-[0.4em] opacity-50">
                    <MessageCircle size={10} /> Canal de Membros
                  </div>
                  <div className="text-2xl font-black uppercase tracking-tight leading-none">
                    Junte-se ao Clube VIP
                  </div>
                  <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest mt-2">
                    Receber Alertas <ArrowRight size={14} className="group-hover:translate-x-2 transition-transform" />
                  </div>
                </button>
            </div>
          </div>
        </section>
      )}

      {showFeed && (
        <section className="space-y-20">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-12">
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 bg-black text-white flex items-center justify-center">
                <ShoppingBag size={24} />
              </div>
              <div>
                <h2 className="text-4xl font-black text-black uppercase tracking-tighter leading-none">Vitrine</h2>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mt-2">Acesso total às ofertas de elite</p>
              </div>
            </div>

            <div className="flex items-center gap-8 border-b border-black/5 pb-2">
              <button
                onClick={() => setFeedMode('offers')}
                className={`text-[10px] font-bold uppercase tracking-[0.2em] transition-all relative ${feedMode === 'offers' ? 'text-black' : 'text-slate-300 hover:text-black'}`}
              >
                Ofertas
                {feedMode === 'offers' && <motion.div layoutId="active" className="absolute -bottom-2.5 left-0 right-0 h-0.5 bg-black" />}
              </button>
              <button
                onClick={() => setFeedMode('coupons')}
                className={`text-[10px] font-bold uppercase tracking-[0.2em] transition-all relative ${feedMode === 'coupons' ? 'text-black' : 'text-slate-300 hover:text-black'}`}
              >
                Cupons
                {feedMode === 'coupons' && <motion.div layoutId="active" className="absolute -bottom-2.5 left-0 right-0 h-0.5 bg-black" />}
              </button>
            </div>
          </div>

          <div className="grid gap-12">
            {feedMode === 'coupons' ? (
              <div className="grid gap-4">
                {feedCoupons.map(coupon => <CouponCard key={coupon.id} coupon={coupon} />)}
              </div>
            ) : (
              <div className="grid gap-8">
                {loading ? (
                  [0, 1, 2, 3].map(i => <div key={i} className="h-44 bg-slate-50 animate-pulse" />)
                ) : (
                  feedProducts.map(p => <ProductListCard key={p.id} product={p} />)
                )}
              </div>
            )}
            
            <div ref={loadMoreRef} className="py-24 flex justify-center">
              {loadingMore && <LoaderCircle className="animate-spin text-black" size={32} />}
            </div>
          </div>
        </section>
      )}
    </div>
  );
});
