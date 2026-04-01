import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, Flame, Sparkles, Ticket, MessageCircle } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { SITE_INFO } from '@/src/lib/site';

interface HomeEditorialProps {
  products: Product[];
  loading: boolean;
  loadingMore: boolean;
  feedPage: number;
  showcaseProducts?: Record<string, Product[]>;
  showcaseLoading?: Record<string, boolean>;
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

const CATEGORY_SHOWCASE = [
  { key: 'eletronicos', title: 'Eletrônicos em alta', subtitle: 'Tecnologia e gadgets que estão rodando bem hoje.', layout: 'highlight' },
  { key: 'casa-e-decoracao', title: 'Casa e decoração', subtitle: 'Achados úteis e visuais para o dia a dia.', layout: 'grid' },
  { key: 'esportes-e-lazer', title: 'Fitness e esporte', subtitle: 'Itens de treino, bem-estar e rotina ativa.', layout: 'list' },
];

function normalizeCategoryValue(value?: string | null) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

export function HomeEditorial({
  products,
  loading,
  loadingMore,
  feedPage,
  showcaseProducts,
  showcaseLoading,
  searchQuery,
  featuredCoupons,
  availablePlatforms,
  selectedPlatform,
  onPlatformSelect,
  loadMoreRef,
}: HomeEditorialProps) {
  const isFilteredMode = Boolean(selectedPlatform || searchQuery.trim());
  const isSearchMode = Boolean(searchQuery.trim());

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
  const quickPicks = isFilteredMode ? [] : visibleProducts.slice(1, 3);
  const heroUsedIds = useMemo(() => {
    return new Set([spotlight, ...quickPicks].filter(Boolean).map((item) => item.id));
  }, [quickPicks, spotlight]);
  const categorySections = useMemo(() => {
    if (isFilteredMode) return [];

    const reservedIds = new Set(Array.from(heroUsedIds));
    const sections: Array<{ key: string; title: string; subtitle: string; layout: string; items: Product[] }> = [];

    for (const section of CATEGORY_SHOWCASE) {
      const dedicatedItems = (showcaseProducts?.[section.key] || []).filter((product) => !reservedIds.has(product.id));
      const fallbackItems = visibleProducts.filter((product) => !reservedIds.has(product.id));
      const shouldWaitForDedicated = Boolean(showcaseLoading?.[section.key]) && dedicatedItems.length === 0;
      if (shouldWaitForDedicated) continue;
      const sourceItems = Array.from(
        new Map([...dedicatedItems, ...fallbackItems].map((product) => [product.id, product])).values()
      );

      const items = sourceItems
        .filter((product) => normalizeCategoryValue(product.category) === section.key)
        .slice(0, 4);

      if (!items.length) continue;

      items.forEach((item) => reservedIds.add(item.id));
      sections.push({ ...section, items });
    }

    return sections;
  }, [heroUsedIds, isFilteredMode, showcaseLoading, showcaseProducts, visibleProducts]);

  const showcaseUsedIds = useMemo(() => {
    return new Set(categorySections.flatMap((section) => section.items.map((item) => item.id)));
  }, [categorySections]);

  const feedProducts = useMemo(() => {
    const base = isSearchMode
      ? visibleProducts
      : isFilteredMode
        ? visibleProducts
        : visibleProducts;

    if (isFilteredMode) return base;
    return base.filter((product) => !heroUsedIds.has(product.id) && !showcaseUsedIds.has(product.id));
  }, [heroUsedIds, isFilteredMode, isSearchMode, showcaseUsedIds, visibleProducts]);

  const visibleFeedProducts = useMemo(() => {
    if (isSearchMode || isFilteredMode) return feedProducts;
    const progressiveLimit = Math.max(8, feedPage * 8);
    return feedProducts.slice(0, progressiveLimit);
  }, [feedPage, feedProducts, isFilteredMode, isSearchMode]);

  const tabs = [
    { label: 'Destaques', href: '#quentes-agora' },
    { label: 'Cupons', href: '#cupons-hoje' },
    { label: 'Lojas', href: '#lojas-em-alta' },
    { label: 'Novidades', href: '#feed-ofertas' },
  ];
  const whatsappGroupUrl = SITE_INFO.whatsappHubPath;

  return (
    <div className="w-full space-y-6 md:space-y-8">
      {!isSearchMode && (
      <section className="ui-card ui-hero-hybrid overflow-hidden">
        <div className="md:hidden space-y-4 px-3 py-4">
          <div className="space-y-3 rounded-xl border border-[#ece7dc] bg-white/90 p-3.5 shadow-[0_12px_30px_rgba(16,33,63,0.06)]">
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
              <Sparkles size={14} className="text-[var(--color-cta)]" />
              Seleção do dia
            </div>
            <div className="space-y-2">
              <h1 className="text-[1.95rem] leading-[0.98] font-semibold tracking-tight text-slate-950">
                Ofertas do dia.
                <br />
                Preço baixo de verdade.
              </h1>
              <p className="text-[14px] leading-relaxed text-slate-600">
                Produtos em alta para você economizar sem perder tempo.
              </p>
            </div>
            <Link
              to="/cupons"
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Ver cupons do dia
              <Ticket size={14} />
            </Link>
            <span className="inline-flex items-center rounded-full bg-[var(--color-primary-soft)] px-4 py-2 text-[11px] font-semibold text-[var(--color-primary-deep)]">
              Cupons, ofertas e avisos em tempo real
            </span>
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

          {loading ? (
            <div className="h-[18rem] animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
          ) : spotlight ? (
            <div className="space-y-3" id="quentes-agora">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-cta-dark)]">
                  Destaques agora
                </div>
                <div className="ui-badge-accent rounded-md p-2 text-[var(--color-cta)]">
                  <Flame size={16} />
                </div>
              </div>
              <SpotlightDealCard product={spotlight} />
              {quickPicks.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5">
                  {quickPicks.map((product) => (
                    <QuickDealCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#d9d9d9] bg-[#f4f4f4] p-6 text-sm text-slate-500">
              Nenhuma oferta encontrada agora.
            </div>
          )}
        </div>

        <div className="hidden md:grid gap-4 px-5 py-4 xl:grid-cols-[0.96fr_1.04fr]">
          <div className="order-1 space-y-3">
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
              <Sparkles size={14} className="text-[var(--color-cta)]" />
              Seleção do dia
            </div>

            <div className="space-y-2">
              <h1 className="text-[1.7rem] md:text-[2.9rem] xl:text-[3.05rem] leading-[0.93] font-semibold tracking-tight text-slate-950">
                Ofertas do dia.
                <br />
                Preço baixo de verdade.
              </h1>
              <p className="max-w-[42ch] text-[13px] md:text-[15px] leading-relaxed text-slate-600">
                Produtos em alta, selecionados todo dia para você economizar sem perder tempo.
              </p>
            </div>

            <Link
              to="/cupons"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--color-primary-deep)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white w-fit"
            >
              Ver cupons do dia
              <Ticket size={14} />
            </Link>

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
              <div id="lojas-em-alta" className="space-y-1.5">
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

          <div className="order-2 space-y-2.5" id="quentes-agora">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-cta-dark)]">
                  Em alta
                </div>
                <div className="text-xl font-semibold tracking-tight text-slate-950">Destaques agora</div>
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
                <div className="hidden md:grid gap-2.5 sm:grid-cols-2">
                  {quickPicks.map((product) => (
                    <div key={product.id}>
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
      )}

      {!isSearchMode && !selectedPlatform && (
        <section className="ui-community-strip px-5 py-4 md:px-6 md:py-5 text-white">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="ui-community-pill inline-flex items-center gap-2 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                <MessageCircle size={13} />
                Comunidade no WhatsApp
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-white">
                  Receba alertas de ofertas antes delas esfriarem.
                </h2>
                <p className="max-w-[62ch] text-sm md:text-[15px] leading-relaxed text-white/82">
                  Cupons, promoções relâmpago e links rápidos enviados direto na comunidade da RedeBrasil Ofertas.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-medium text-white/78">
                <span className="ui-community-pill px-3 py-1.5">Cupons em tempo real</span>
                <span className="ui-community-pill px-3 py-1.5">Promoções relâmpago</span>
                <span className="ui-community-pill px-3 py-1.5">Avisos rápidos</span>
              </div>
            </div>

            <Link
              to={whatsappGroupUrl}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[var(--color-primary-deep)] shadow-[0_12px_30px_rgba(10,26,68,0.24)]"
            >
              Entrar no grupo
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      )}

      {!isSearchMode && !selectedPlatform && !loading && featuredCoupons.length > 0 && (
        <section id="cupons-hoje" className="ui-card px-4 py-5 md:px-6 md:py-6">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">Cupons</div>
              <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-950">Cupons em destaque</h2>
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

      {!isSearchMode && !selectedPlatform && !loading && categorySections.length > 0 && (
        <section className="space-y-5">
          {categorySections.map((section) => (
            <div key={section.key} className="ui-card px-4 py-5 md:px-6 md:py-6">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">
                    Categoria
                  </div>
                  <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-950">
                    {section.title}
                  </h2>
                  <div className="mt-1 text-xs text-slate-500">{section.subtitle}</div>
                </div>
              </div>

              {section.layout === 'highlight' && section.items[0] ? (
                section.items.length > 1 ? (
                  <div className="grid items-stretch gap-3 xl:grid-cols-[1.12fr_0.88fr]">
                    <SpotlightDealCard product={section.items[0]} showBadge={false} />
                    <div className="grid h-full gap-3 self-stretch xl:grid-rows-3">
                      {section.items.slice(1).map((product) => (
                        <QuickDealCard key={product.id} product={product} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <SpotlightDealCard product={section.items[0]} showBadge={false} />
                )
              ) : null}

              {section.layout === 'grid' ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {section.items.map((product, index) => (
                    <div
                      key={product.id}
                      className={section.items.length % 2 === 1 && index === section.items.length - 1 ? 'xl:col-span-2' : ''}
                    >
                      <ProductListCard product={product} ctaLabel="Ver oferta" />
                    </div>
                  ))}
                </div>
              ) : null}

              {section.layout === 'list' ? (
                <div className="grid gap-3">
                  {section.items.map((product) => (
                    <QuickDealCard key={product.id} product={product} />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </section>
      )}

      <section className="space-y-5" id="feed-ofertas">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">
              {isSearchMode ? 'Busca' : 'Feed'}
            </div>
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-950">
              {isSearchMode ? `Resultados para "${searchQuery.trim()}"` : 'Ofertas de hoje'}
            </h2>
            <div className="mt-1 text-xs text-slate-500">
              {isSearchMode ? `${feedProducts.length} resultados encontrados` : `${visibleFeedProducts.length} ofertas carregadas`}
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
            {visibleFeedProducts.map((product) => (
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

function SpotlightDealCard({ product, showBadge = true }: { product: Product; showBadge?: boolean }) {
  return (
    <Link to={getProductPath(product)} className="ui-card block overflow-hidden transition-colors hover:border-[#d8d8d8]">
      <div className="p-3.5 md:grid md:grid-cols-[0.92fr_1.08fr] md:gap-4 md:p-3.5">
        <div className="ui-media-surface mb-3 flex min-h-[176px] items-center justify-center overflow-hidden p-0 md:mb-0 md:min-h-[186px]">
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover object-top"
            loading="lazy"
          />
        </div>

        <div className="min-w-0 space-y-2.5">
          {showBadge && (
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]">
              <Flame size={12} className="text-[var(--color-cta)]" />
              Destaque do momento
            </div>
          )}
          <h3 className="line-clamp-3 capitalize text-[1.16rem] md:text-[1.7rem] leading-[1.05] font-semibold tracking-tight text-slate-900">
            {product.name}
          </h3>
          <div className="flex items-baseline gap-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] leading-none text-slate-400">Vendido por</div>
            <div className="text-sm font-semibold leading-none capitalize text-slate-900">{product.platform}</div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">R$</span>
            <span className="text-[1.9rem] md:text-[2.2rem] leading-none font-semibold tracking-tight text-blue-700">
              {formatPrice(product.price)}
            </span>
          </div>
          <div className="ui-btn-primary w-fit flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]">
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
      className="ui-card group flex h-full min-h-[88px] items-center gap-2.5 p-2.5 transition-colors hover:border-[#d9d9d9] hover:bg-[#fafafa]"
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white p-0.5">
        <img src={product.image_url} alt={product.name} className="h-full w-full object-contain" loading="eager" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 capitalize text-[12px] font-semibold leading-snug text-slate-900 group-hover:text-blue-600">
          {product.name}
        </h3>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">Vendido por</span>
          <span className="text-[12px] font-semibold leading-none capitalize text-slate-900">{product.platform}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">R$</span>
            <span className="text-[1.3rem] leading-none font-semibold tracking-tight text-blue-600">
              {formatPrice(product.price)}
            </span>
          </div>
          <span className="ui-btn-primary inline-flex flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]">
            Ver oferta
            <ArrowRight size={14} className="block shrink-0" />
          </span>
        </div>
      </div>
    </Link>
  );
}
