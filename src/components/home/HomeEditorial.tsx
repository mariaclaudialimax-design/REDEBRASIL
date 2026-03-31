import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, Flame, Sparkles, Ticket } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';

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

const money = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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
  const isFilteredMode = Boolean(selectedPlatform || searchQuery.trim());

  const visibleProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return products;

    return products.filter((product) => {
      const haystack = [product.name, product.platform, product.category]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [products, searchQuery]);

  const spotlight = visibleProducts[0];
  const quickPicks = isFilteredMode ? [] : visibleProducts.slice(1, 5);
  const feedProducts = isFilteredMode ? visibleProducts.slice(1) : visibleProducts.slice(4);

  const tabs = [
    { label: 'Quentes', href: '#quentes-agora' },
    { label: 'Cupons', href: '#cupons-hoje' },
    { label: 'Lojas', href: '#lojas-em-alta' },
    { label: 'Recentes', href: '#feed-ofertas' },
  ];

  return (
    <div className="w-full space-y-6 md:space-y-8">
      <section className="ui-card">
        <div className="grid gap-4 px-3 py-4 md:px-5 md:py-5 xl:grid-cols-[1.08fr_0.92fr]">
          <div className="order-2 space-y-3 xl:order-1">
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
              <Sparkles size={14} className="text-[var(--color-cta)]" />
              Radar de ofertas
            </div>

            <div className="space-y-2">
              <h1 className="text-[1.7rem] md:text-[3.2rem] xl:text-[3.5rem] leading-[0.93] font-semibold tracking-tight text-slate-950">
                Ofertas reais.
                <br />
                Clique e compre.
              </h1>
              <p className="max-w-xl text-[13px] md:text-[15px] leading-relaxed text-slate-600">
                Achados com preço baixo para você economizar sem perder tempo.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <a
                href="#quentes-agora"
                className="ui-btn-primary w-full sm:w-auto px-4 py-2.5 text-sm"
              >
                Ver ofertas
                <ArrowRight size={16} />
              </a>
              <Link
                to="/cupons"
                className="ui-btn-secondary w-full sm:w-auto px-4 py-2.5 text-sm hover:bg-[#f7f7f7]"
              >
                Ver cupons
                <Ticket size={16} />
              </Link>
            </div>

            <div className="hidden md:flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {tabs.map((tab) => (
                <a
                  key={tab.label}
                  href={tab.href}
                  className="ui-chip shrink-0 bg-[#f7f7f7] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] hover:bg-[#efefef]"
                >
                  {tab.label}
                </a>
              ))}
            </div>

            {availablePlatforms.length > 0 && (
              <div id="lojas-em-alta" className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Lojas em alta
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => onPlatformSelect?.(null)}
                    className={`ui-chip shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                      !selectedPlatform ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f2f6ff]'
                    }`}
                  >
                    Todas
                  </button>
                  {availablePlatforms.slice(0, 4).map((platform) => (
                    <button
                      key={platform.name}
                      type="button"
                      onClick={() => onPlatformSelect?.(platform.name)}
                      className={`ui-chip shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                        selectedPlatform === platform.name
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'hover:bg-[#f2f6ff]'
                      }`}
                    >
                      {platform.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="order-1 space-y-3 xl:order-2" id="quentes-agora">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-cta-dark)]">
                  Agora
                </div>
                <div className="text-xl font-semibold tracking-tight text-slate-950">Quentes agora</div>
              </div>
              <div className="ui-badge-accent rounded-md p-2 text-[var(--color-cta)]">
                <Flame size={18} />
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                <div className="h-[18rem] animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                <div className="grid gap-3 sm:grid-cols-2">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="h-24 animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                  ))}
                </div>
              </div>
            ) : spotlight ? (
              <div className="space-y-3">
                <SpotlightDealCard product={spotlight} />
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {quickPicks.map((product, idx) => (
                    <div key={product.id} className={idx > 1 ? 'hidden md:block' : ''}>
                      <QuickDealCard product={product} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#d9d9d9] bg-[#f4f4f4] p-6 text-sm text-slate-500">
                Nenhuma oferta encontrada agora.
              </div>
            )}
          </div>
        </div>
      </section>

      {!selectedPlatform && !loading && featuredCoupons.length > 0 && (
        <section id="cupons-hoje" className="ui-card px-4 py-5 md:px-6 md:py-6">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">
                Cupons
              </div>
              <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-950">
                Cupons em destaque
              </h2>
            </div>
            <Link to="/cupons" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600">
              Ver todos
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {featuredCoupons.slice(0, 3).map((coupon) => (
              <Link
                key={coupon.id}
                to="/cupons"
                className="ui-card-muted p-4 transition-colors hover:border-[#d8d8d8] hover:bg-[#f2f6ff]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    {coupon.store || coupon.platform}
                  </div>
                  <Ticket size={14} className="text-blue-500" />
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-slate-900">
                  {coupon.description}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="rounded-md border border-[#e1e1e1] bg-white px-2.5 py-1 text-[10px] font-mono font-semibold text-slate-700">
                    {coupon.code}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-600">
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
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">Feed</div>
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-950">
              Mais ofertas recentes
            </h2>
            <div className="mt-1 text-xs text-slate-500">
              {feedProducts.length} itens carregados
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 text-sm font-semibold text-slate-500">
            <Clock3 size={16} className="text-[var(--color-cta)]" />
            Atualizado em tempo real
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-xl border border-[#ececec] bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {feedProducts.map((product) => (
              <ProductListCard key={product.id} product={product} ctaLabel="Ver oferta" />
            ))}
          </div>
        )}

        <div ref={loadMoreRef} className="py-4">
          {loadingMore && (
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-500">
              <Flame size={16} className="text-[var(--color-cta)]" />
              Carregando mais ofertas...
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function formatPrice(price: number | null | undefined) {
  return money.format(price || 0);
}

function getProductPath(product: Product) {
  return `/${product.slug || product.id}`;
}

function SpotlightDealCard({ product }: { product: Product }) {
  return (
    <Link to={getProductPath(product)} className="ui-card block overflow-hidden transition-colors hover:border-[#d8d8d8]">
      <div className="p-3 md:grid md:grid-cols-[1fr_1fr] md:gap-4 md:p-4">
        <div className="mb-3 flex min-h-[170px] items-center justify-center rounded-md border border-[#ececec] bg-[#f6f6f6] p-3 md:mb-0 md:min-h-[220px]">
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover object-top"
            loading="lazy"
          />
        </div>

        <div className="min-w-0 space-y-2.5">
          <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]">
            <Flame size={12} className="text-[var(--color-cta)]" />
            Oferta em destaque
          </div>
          <h3 className="line-clamp-3 capitalize text-[1.4rem] md:text-[1.95rem] leading-[1.02] font-semibold tracking-tight text-slate-900">
            {product.name}
          </h3>
          <div className="flex items-center gap-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Vendido por
            </div>
            <div className="text-sm font-semibold capitalize text-slate-900">{product.platform}</div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">R$</span>
            <span className="text-[2.1rem] md:text-[2.5rem] leading-none font-semibold tracking-tight text-blue-700">
              {formatPrice(product.price)}
            </span>
          </div>
          <div className="ui-btn-primary w-fit flex-nowrap px-4 py-2 text-xs uppercase tracking-[0.12em]">
            <span className="leading-none">Ver oferta</span>
            <ArrowRight size={14} className="block shrink-0" />
          </div>
        </div>
      </div>
    </Link>
  );
}

function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link
      to={getProductPath(product)}
      className="ui-card group flex items-center gap-2.5 p-2.5 transition-colors hover:border-[#d9d9d9] hover:bg-[#fafafa]"
    >
      <div className="ui-card-muted flex h-14 w-14 shrink-0 items-center justify-center p-1.5">
        <img src={product.image_url} alt={product.name} className="h-full w-full object-contain" loading="lazy" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 capitalize text-[12px] font-semibold leading-snug text-slate-900 group-hover:text-blue-600">
          {product.name}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">R$</span>
          <span className="text-[1.3rem] leading-none font-semibold tracking-tight text-blue-600">
            {formatPrice(product.price)}
          </span>
        </div>
      </div>
    </Link>
  );
}
