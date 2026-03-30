import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sparkles, Flame, BadgeInfo, ArrowUpRight, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { BannerRenderer } from '@/src/components/BannerRenderer';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';

interface HomeEditorialProps {
  products: Product[];
  loading: boolean;
  loadingMore: boolean;
  searchQuery: string;
  featuredCoupons: any[];
  availablePlatforms: { name: string; icon: string }[];
  selectedPlatform?: string | null;
  onPlatformSelect?: (platform: string | null) => void;
  loadMoreRef: React.RefCallback<Element>;
}

const highlightStats = [
  { label: 'Ofertas verificadas', value: 'Curadoria diária', icon: ShieldCheck },
  { label: 'Categorias vivas', value: '9 frentes', icon: BadgeInfo },
  { label: 'Oferta em destaque', value: 'Atualização constante', icon: Flame },
];

export function HomeEditorial({
  products,
  loading,
  loadingMore,
  searchQuery,
  featuredCoupons,
  availablePlatforms,
  selectedPlatform,
  onPlatformSelect,
  loadMoreRef,
}: HomeEditorialProps) {
  const heroCategories = PRODUCT_CATEGORIES.slice(0, 6);
  const visibleProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) => {
      const haystack = [
        product.name,
        product.platform,
        product.category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [products, searchQuery]);

  return (
    <div className="space-y-8 md:space-y-10 w-full">
      <section className="relative overflow-hidden rounded-[2rem] md:rounded-[2.5rem] bg-[#071428] text-white border border-white/5 shadow-[0_30px_80px_-30px_rgba(7,20,40,0.65)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.25),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(245,158,11,0.14),transparent_30%)]" />
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="absolute -left-20 bottom-0 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative grid gap-8 px-5 py-7 md:grid-cols-[1.2fr_0.8fr] md:px-8 md:py-9">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[11px] font-black uppercase tracking-[0.32em] text-blue-100">
              <Sparkles size={14} className="text-amber-300" />
              Curadoria premium de ofertas
            </div>

            <div className="space-y-4 max-w-2xl">
            <h1 className="text-3xl md:text-5xl xl:text-6xl font-black leading-[0.95] tracking-tight">
                A vitrine mais forte de afiliados no Brasil.
              </h1>
              <p className="max-w-xl text-sm md:text-lg text-blue-100/80 leading-relaxed">
                Ofertas selecionadas, categorias organizadas e uma experiência pensada para vender sem parecer catálogo bagunçado.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/cupons"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-black text-slate-900 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5"
              >
                Ver cupons
                <ChevronRight size={16} />
              </Link>
              <a
                href="#feed-ofertas"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-white/90 transition-colors hover:bg-white/10"
              >
                Explorar ofertas
                <ArrowUpRight size={16} />
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {highlightStats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                    <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-amber-300">
                      <Icon size={18} />
                    </div>
                    <div className="text-[11px] font-black uppercase tracking-[0.2em] text-blue-100/60">{stat.label}</div>
                    <div className="mt-1 text-lg font-black text-white">{stat.value}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-[1.75rem] border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-100/60">Categorias</div>
                  <div className="text-xl font-black">Atalhos inteligentes</div>
                </div>
                <div className="rounded-full bg-white/10 p-2 text-amber-300">
                  <ShoppingBag size={18} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {heroCategories.map((category) => (
                  <Link
                    key={category}
                    to={`/categoria/${getCategorySlug(category)}`}
                    className="rounded-full border border-white/10 bg-slate-950/40 px-4 py-2 text-[11px] font-black uppercase tracking-[0.18em] text-white/90 transition-colors hover:bg-white/10"
                  >
                    {category}
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-[1.75rem] border border-white/10 bg-white p-4 text-slate-900 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)]">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-500/80">Loja forte</div>
                  <div className="text-xl font-black">Radar diário</div>
                </div>
                <div className="rounded-full bg-blue-50 p-2 text-blue-600">
                  <Flame size={18} />
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {availablePlatforms.slice(0, 4).map((platform) => (
                  <button
                    key={platform.name}
                    onClick={() => onPlatformSelect?.(platform.name)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
                      selectedPlatform === platform.name
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-100 bg-slate-50 text-slate-700 hover:border-blue-100 hover:bg-blue-50/70'
                    }`}
                  >
                    <img src={platform.icon} alt={platform.name} className="h-5 w-5 object-contain" />
                    <span className="flex-1 text-sm font-bold">{platform.name}</span>
                    <ChevronRight size={16} className="opacity-50" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {!selectedPlatform && !loading && featuredCoupons.length > 0 && (
        <section className="rounded-[2rem] bg-white p-5 md:p-8 border border-slate-100 shadow-sm">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-500/70">Cupons</div>
              <h2 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">Vantagens que convertem</h2>
            </div>
            <Link to="/cupons" className="inline-flex items-center gap-2 text-sm font-bold text-blue-600">
              Ver todos <ChevronRight size={16} />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {featuredCoupons.map((coupon) => (
              <Link
                key={coupon.id}
                to="/cupons"
                className="rounded-2xl border border-slate-100 bg-slate-50 p-4 transition-all hover:-translate-y-0.5 hover:border-blue-100 hover:bg-blue-50/60"
              >
                <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
                  {coupon.store || coupon.platform}
                </div>
                <div className="mt-2 line-clamp-2 text-base font-bold text-slate-900">
                  {(coupon.description || '').toLowerCase()}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-mono font-bold">
                    {coupon.code}
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-600">
                    {coupon.discount_value} OFF
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-500/70">Feed</div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">Ofertas selecionadas hoje</h2>
          </div>
          <div className="hidden md:block text-sm font-medium text-slate-500">
            {products.length} produtos no radar
          </div>
        </div>

        <BannerRenderer position="feed_inline" index={0} className="hidden lg:block w-full aspect-[21/5] rounded-[2rem]" />

        {loading ? (
          <div className="grid gap-4">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-[1.75rem] border border-slate-100 bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {visibleProducts.map((product) => (
              <ProductListCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div ref={loadMoreRef} className="py-4">
          {loadingMore && (
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-slate-500">
              <Flame size={16} className="text-blue-500" />
              Carregando mais ofertas...
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
