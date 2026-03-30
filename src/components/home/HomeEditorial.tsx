import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sparkles, Flame, BadgeInfo, ArrowUpRight, ShieldCheck, ShoppingBag, Ticket, Clock3, Store } from 'lucide-react';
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

const portalStats = [
  { label: 'Promoções novas', value: 'todo dia', icon: Clock3 },
  { label: 'Cupons ativos', value: 'selecionados', icon: Ticket },
  { label: 'Curadoria', value: 'na mão', icon: ShieldCheck },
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

  const hotProducts = visibleProducts.slice(0, 4);
  const feedProducts = visibleProducts.length > 4 ? visibleProducts.slice(4) : visibleProducts;

  return (
    <div className="w-full space-y-8 md:space-y-10">
      <section className="relative overflow-hidden rounded-[2rem] md:rounded-[2.5rem] border border-slate-200 bg-white shadow-[0_18px_50px_-24px_rgba(15,23,42,0.2)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.08),transparent_32%),radial-gradient(circle_at_bottom_left,rgba(245,158,11,0.08),transparent_28%)]" />
        <div className="relative grid gap-6 px-5 py-6 md:grid-cols-[1.25fr_0.75fr] md:px-8 md:py-8">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-[11px] font-black uppercase tracking-[0.28em] text-blue-700">
              <Sparkles size={14} className="text-blue-500" />
              Ofertas e cupons do dia
            </div>

            <div className="space-y-3 max-w-2xl">
              <h1 className="text-3xl md:text-5xl xl:text-6xl font-black leading-[0.94] tracking-tight text-slate-950">
                As melhores promoções reunidas num só lugar.
              </h1>
              <p className="max-w-xl text-sm md:text-lg text-slate-600 leading-relaxed">
                Uma vitrine viva com cupons, ofertas relâmpago e achados organizados para você economizar sem perder tempo caçando preço.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/cupons"
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-black text-white shadow-lg shadow-slate-900/10 transition-transform hover:-translate-y-0.5"
              >
                Ver cupons
                <ChevronRight size={16} />
              </Link>
              <a
                href="https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Entrar no grupo
                <ArrowUpRight size={16} />
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {portalStats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm">
                      <Icon size={18} />
                    </div>
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">{stat.label}</div>
                    <div className="mt-1 text-lg font-black text-slate-950">{stat.value}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-[1.5rem] border border-slate-200 bg-slate-950 p-4 text-white shadow-[0_24px_60px_-30px_rgba(15,23,42,0.45)]">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-100/60">Categorias em alta</div>
                  <div className="text-xl font-black">Atalhos rápidos</div>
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
                    className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[11px] font-black uppercase tracking-[0.16em] text-white/90 transition-colors hover:bg-white/10"
                  >
                    {category}
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-[1.5rem] border border-slate-200 bg-white p-4 text-slate-900 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600/80">Lojas em foco</div>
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
        <section className="rounded-[2rem] border border-slate-200 bg-white p-5 md:p-8 shadow-sm">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600/70">Cupons</div>
              <h2 className="text-2xl md:text-3xl font-black tracking-tight text-slate-950">Cupons que valem a pena</h2>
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
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-all hover:-translate-y-0.5 hover:border-blue-100 hover:bg-blue-50/60"
              >
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">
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

      <section className="space-y-5" id="feed-ofertas">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600/70">Agora</div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight text-slate-950">Promoções quentes agora</h2>
          </div>
          <div className="hidden md:block text-sm font-medium text-slate-500">
            {visibleProducts.length} ofertas no radar
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {hotProducts.map((product) => (
            <CompactOfferCard key={product.id} product={product} />
          ))}
        </div>

        <BannerRenderer position="feed_inline" index={0} className="hidden lg:block w-full aspect-[21/5] rounded-[2rem]" />

        {featuredCoupons.length > 0 && (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-5 md:p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600/70">Mais vistos</div>
                <h3 className="text-xl md:text-2xl font-black tracking-tight text-slate-950">Cupons e ofertas em destaque</h3>
              </div>
              <Link to="/cupons" className="inline-flex items-center gap-2 text-sm font-bold text-blue-600">
                Abrir cupons <ChevronRight size={16} />
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {featuredCoupons.slice(0, 3).map((coupon) => (
                <Link
                  key={coupon.id}
                  to="/cupons"
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-all hover:border-blue-100 hover:bg-blue-50/60"
                >
                  <div className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">
                    {coupon.store || coupon.platform}
                  </div>
                  <div className="mt-2 text-sm font-bold text-slate-900 line-clamp-2">
                    {coupon.description}
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-slate-700 border border-slate-200">
                      {coupon.code}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600/70">Feed completo</div>
              <h3 className="text-xl md:text-2xl font-black tracking-tight text-slate-950">Mais ofertas recentes</h3>
            </div>
            <div className="hidden md:flex items-center gap-2 text-sm font-medium text-slate-500">
              <Flame size={16} className="text-blue-500" />
              Atualizado em tempo real
            </div>
          </div>

          {loading ? (
            <div className="grid gap-4">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-[1.75rem] border border-slate-100 bg-white" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4">
              {feedProducts.map((product) => (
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
        </div>
      </section>
    </div>
  );
}

function CompactOfferCard({ product }: { product: Product }) {
  const price = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(product.price || 0);

  return (
    <Link
      to={`/${product.slug || product.id}`}
      className="group rounded-[1.5rem] border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-100 hover:shadow-md"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 p-2">
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-contain"
            loading="lazy"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black uppercase tracking-[0.22em] text-blue-600/70">Quente agora</div>
          <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-slate-900 group-hover:text-blue-600">
            {product.name}
          </h3>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-black text-blue-600">R$</span>
            <span className="text-xl font-black tracking-tight text-blue-600">{price}</span>
          </div>
          <div className="mt-2 text-[11px] font-medium text-slate-500 capitalize">
            {product.platform}
          </div>
        </div>
      </div>
    </Link>
  );
}
