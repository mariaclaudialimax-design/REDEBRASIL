import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, Copy, ExternalLink, Flame, Sparkles, Ticket, MessageCircle, X } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { useWhatsAppGroupsModal } from '@/src/components/WhatsAppGroupsModal';
interface HomeEditorialProps {
  products: Product[];
  loading: boolean;
  loadingMore: boolean;
  feedPage: number;
  searchQuery: string;
  featuredCoupons: any[];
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

export function HomeEditorial({
  products,
  loading,
  loadingMore,
  feedPage,
  searchQuery,
  featuredCoupons,
  availablePlatforms,
  selectedPlatform,
  onPlatformSelect,
  loadMoreRef,
  renderMode = 'full',
}: HomeEditorialProps) {
  const { openWhatsAppGroupsModal } = useWhatsAppGroupsModal();
  const [selectedFeaturedCoupon, setSelectedFeaturedCoupon] = useState<any | null>(null);
  const [featuredCouponCopied, setFeaturedCouponCopied] = useState(false);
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

  const feedProducts = useMemo(() => {
    if (isFilteredMode) return visibleProducts;
    return visibleProducts.filter((product) => !heroUsedIds.has(product.id));
  }, [heroUsedIds, isFilteredMode, visibleProducts]);

  const visibleFeedProducts = useMemo(() => feedProducts, [feedProducts]);

  const selectedFeaturedStore = selectedFeaturedCoupon?.store || selectedFeaturedCoupon?.platform || 'Loja parceira';
  const selectedFeaturedTitle = String(
    selectedFeaturedCoupon?.title || selectedFeaturedCoupon?.description || 'Oferta com benefício'
  ).trim();
  const selectedFeaturedCode = String(selectedFeaturedCoupon?.code || '').trim();
  const selectedFeaturedHasCode = isCodeCoupon(selectedFeaturedCode);
  const selectedFeaturedBenefit = formatCouponBenefit(
    selectedFeaturedCoupon?.discount_value || '',
    selectedFeaturedHasCode
  );
  const showHero = renderMode !== 'feed';
  const showFeed = renderMode !== 'hero';
  const showMobileSections = renderMode === 'full';

  const openFeaturedCouponStore = () => {
    if (!selectedFeaturedCoupon?.id) return;
    window.open(`/api/redirect?coupon_id=${selectedFeaturedCoupon.id}`, '_blank', 'noopener,noreferrer');
  };

  const copyFeaturedCouponAndOpen = async () => {
    if (!selectedFeaturedCoupon) return;

    if (!selectedFeaturedHasCode) {
      openFeaturedCouponStore();
      return;
    }

    await navigator.clipboard.writeText(selectedFeaturedCode);
    setFeaturedCouponCopied(true);
    openFeaturedCouponStore();
    window.setTimeout(() => setFeaturedCouponCopied(false), 1400);
  };

  return (
    <>
    <div className="w-full space-y-6 md:space-y-8">
      {showHero && !isSearchMode && (
        <section className="ui-card ui-hero-hybrid overflow-hidden">
          <div className="md:hidden space-y-4 px-3 py-4">
            <div className="space-y-3 rounded-xl border border-[#ece7dc] bg-white/90 p-3.5 shadow-[0_12px_30px_rgba(16,33,63,0.06)]">
              <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                <Sparkles size={14} className="text-[var(--color-promo)]" />
                Curadoria em destaque
              </div>
              <div className="space-y-2">
                <h1 className="display-hero text-[1.82rem] text-slate-950">
                  Ofertas verificadas
                  <br />
                  para economizar de verdade.
                </h1>
                <p className="text-lead-muted max-w-[30ch] text-[14px]">
                  As melhores oportunidades das lojas mais buscadas, atualizadas em tempo real.
                </p>
              </div>
              <Link
                to="/cupons"
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Ver cupons em destaque
                <Ticket size={14} />
              </Link>
              <span className="inline-flex items-center rounded-full bg-[var(--color-primary-soft)] px-4 py-2 text-[11px] font-semibold text-[var(--color-primary-deep)]">
                Ofertas e cupons atualizados ao longo do dia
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
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-promo)]">
                    Destaques agora
                  </div>
                  <div className="ui-badge-accent rounded-md p-2 text-[var(--color-promo)]">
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
            <div className="order-1 space-y-4">
              <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                <Sparkles size={14} className="text-[var(--color-promo)]" />
                Ofertas verificadas
              </div>

              <div className="space-y-2">
                <h1 className="display-hero text-[1.7rem] md:text-[2.35rem] xl:text-[2.55rem] text-slate-950">
                  As melhores ofertas do dia,
                  <br />
                  em um só lugar.
                </h1>
                <p className="text-lead-muted max-w-[42ch] text-[13px] md:text-[15px]">
                  Encontre promoções verificadas, filtre por loja e acesse rápido a página oficial da oferta.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                  Atualizações em tempo real
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                  Acesso direto às lojas
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                  Cupons e ofertas verificados
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="#feed-ofertas"
                  className="ui-btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em]"
                >
                  Explorar feed
                  <ArrowRight size={14} />
                </a>
                <Link
                  to="/cupons"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 hover:bg-slate-50"
                >
                  Ver cupons
                  <Ticket size={14} />
                </Link>
              </div>

              {availablePlatforms.length > 0 && (
                <div id="lojas-em-alta" className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    Filtrar por loja
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onPlatformSelect?.(null)}
                      className={`ui-chip px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                        !selectedPlatform ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f2f6ff]'
                      }`}
                    >
                      Todas
                    </button>
                    {availablePlatforms.slice(0, 5).map((platform) => (
                      <button
                        key={platform.name}
                        type="button"
                        onClick={() => onPlatformSelect?.(platform.name)}
                        className={`ui-chip px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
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
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-promo)]">
                    Em alta
                  </div>
                  <div className="display-section text-[1.15rem] text-slate-950">Destaques agora</div>
                </div>
                <div className="ui-badge-accent rounded-md p-2 text-[var(--color-promo)]">
                  <Flame size={18} />
                </div>
              </div>

              {loading ? (
                <div className="space-y-3">
                  <div className="h-[18rem] animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                  <div className="grid gap-3">
                    {[0, 1].map((item) => (
                      <div key={item} className="h-24 animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                    ))}
                  </div>
                </div>
              ) : spotlight ? (
                <div className="space-y-3">
                  <SpotlightDealCard product={spotlight} />
                  <div className="hidden md:grid gap-2.5">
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

      {showMobileSections && !isSearchMode && !selectedPlatform && (
        <section className="ui-community-strip px-5 py-4 md:px-6 md:py-5 text-white lg:hidden">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="ui-community-pill inline-flex items-center gap-2 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                <MessageCircle size={13} />
                Comunidade no WhatsApp
              </div>
              <div className="space-y-1.5">
                <h2 className="display-section text-[1.15rem] md:text-[1.65rem] text-white">
                  Receba alertas de ofertas antes delas esfriarem.
                </h2>
                <p className="max-w-[62ch] text-sm md:text-[15px] leading-[1.65] text-white/82">
                  Cupons, Promoções relâmpago e links rápidos enviados direto na comunidade da RedeBrasil Ofertas.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-medium text-white/78">
                <span className="ui-community-pill px-3 py-1.5">Cupons em tempo real</span>
                <span className="ui-community-pill px-3 py-1.5">Promoções relâmpago</span>
                <span className="ui-community-pill px-3 py-1.5">Avisos rápidos</span>
              </div>
            </div>

            <button
              type="button"
              onClick={openWhatsAppGroupsModal}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[var(--color-primary-deep)] shadow-[0_12px_30px_rgba(10,26,68,0.24)]"
            >
              Entrar no grupo
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {showMobileSections && !isSearchMode && !selectedPlatform && !loading && featuredCoupons.length > 0 && (
        <section id="cupons-hoje" className="ui-card px-4 py-4 lg:hidden">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-600/80">Cupons</div>
              <h2 className="display-section text-[1.08rem] text-slate-950">Cupons em destaque</h2>
            </div>
            <Link to="/cupons" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600">
              Ver todos
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="space-y-2.5">
            {featuredCoupons.slice(0, 3).map((coupon) => (
              <button
                key={coupon.id}
                type="button"
                onClick={() => {
                  setFeaturedCouponCopied(false);
                  setSelectedFeaturedCoupon(coupon);
                }}
                className="block w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-[#d8d8d8] hover:bg-[#f8fbff]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      {coupon.store || coupon.platform}
                    </div>
                    <div className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900">
                      {coupon.title || coupon.description}
                    </div>
                  </div>
                  <Ticket size={14} className="mt-0.5 shrink-0 text-blue-500" />
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center justify-center rounded-full bg-[var(--color-cta)] px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                    {coupon.code === 'ATIVAR OFERTA' ? 'Ativar oferta' : 'Ver cupom'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {showFeed && (
      <section className="min-w-0 space-y-5" id="feed-ofertas">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600/80">
                {isSearchMode ? 'Busca' : 'Feed'}
              </div>
              <h2 className="display-section text-[1.15rem] md:text-[1.7rem] text-slate-950">
                {isSearchMode ? `Resultados para "${searchQuery.trim()}"` : 'Ofertas de hoje'}
              </h2>
              <div className="mt-1 text-xs text-slate-500">
                {isSearchMode ? `${feedProducts.length} resultados encontrados` : `${visibleFeedProducts.length} ofertas carregadas`}
              </div>
            </div>
            <div className="hidden md:flex items-center gap-2 text-sm font-semibold text-slate-500">
              <Clock3 size={16} className="text-[var(--color-promo)]" />
              Atualizações em tempo real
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
                <Flame size={16} className="text-[var(--color-promo)]" />
                Carregando mais ofertas...
              </div>
            )}
          </div>
      </section>
      )}

    </div>
    {selectedFeaturedCoupon && (
      <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/45 p-3 md:items-center">
        <button
          className="absolute inset-0"
          aria-label="Fechar"
          onClick={() => {
            setSelectedFeaturedCoupon(null);
            setFeaturedCouponCopied(false);
          }}
        />

        <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
          <button
            onClick={() => {
              setSelectedFeaturedCoupon(null);
              setFeaturedCouponCopied(false);
            }}
            className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500"
            aria-label="Fechar popup"
          >
            <X size={16} />
          </button>

          <div className="pr-8">
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{selectedFeaturedStore}</div>
            <h4 className="mt-1 text-lg font-semibold leading-tight text-slate-900">{selectedFeaturedTitle}</h4>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Benefício</div>
            <div className="mt-1 inline-flex items-center gap-2 text-sm font-bold text-slate-900">
              <Ticket size={14} />
              {selectedFeaturedBenefit}
            </div>
            {selectedFeaturedHasCode && (
              <div className="mt-2 rounded-lg border border-[#cfe4ff] bg-[#edf5ff] px-3 py-2 font-mono text-base font-bold text-[#0a2942]">
                {selectedFeaturedCode}
              </div>
            )}
          </div>

          <button
            onClick={copyFeaturedCouponAndOpen}
            className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white ${
              featuredCouponCopied ? 'bg-emerald-600' : 'bg-[#00bf63] hover:bg-[#00a857]'
            }`}
          >
            {selectedFeaturedHasCode
              ? featuredCouponCopied
                ? 'Copiado, abrindo loja'
                : 'Copiar e ir para loja'
              : 'Ir para oferta'}
            {selectedFeaturedHasCode ? (
              featuredCouponCopied ? <CheckCircle2 size={16} /> : <Copy size={16} />
            ) : (
              <ExternalLink size={16} />
            )}
          </button>

          {selectedFeaturedHasCode && (
            <button
              onClick={openFeaturedCouponStore}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Abrir loja sem copiar
              <ExternalLink size={15} />
            </button>
          )}
        </div>
      </div>
    )}
    </>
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
            loading="eager"
            decoding="async"
            fetchPriority="high"
          />
        </div>

        <div className="min-w-0 space-y-2.5">
          {showBadge && (
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]">
              <Flame size={12} className="text-[var(--color-promo)]" />
              Destaque do momento
            </div>
          )}
          <h3 className="font-display line-clamp-3 capitalize text-[1.16rem] md:text-[1.7rem] leading-[1.05] font-semibold tracking-tight text-slate-900">
            {product.name}
          </h3>
          <div className="flex items-baseline gap-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] leading-none text-slate-400">Vendido por</div>
            <div className="text-sm font-semibold leading-none capitalize text-slate-900">{product.platform}</div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-700">R$</span>
            <span className="text-[1.9rem] md:text-[2.2rem] leading-none font-semibold tracking-tight text-slate-900">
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
        <img src={product.image_url} alt={product.name} className="h-full w-full object-contain" loading="eager" decoding="async" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 capitalize text-[12px] font-semibold leading-snug text-slate-900 group-hover:text-slate-700">
          {product.name}
        </h3>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">Vendido por</span>
          <span className="text-[12px] font-semibold leading-none capitalize text-slate-900">{product.platform}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">R$</span>
            <span className="text-[1.3rem] leading-none font-semibold tracking-tight text-slate-900">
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

function isCodeCoupon(code: string) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

function formatCouponBenefit(rawBenefit: string, hasCopyableCode: boolean) {
  const clean = String(rawBenefit || '').replace(/\s+/g, ' ').trim();
  const percentMatch = clean.match(/(\d{1,2})\s*%/);
  if (percentMatch) return `${percentMatch[1]}% OFF`;
  const currencyMatch = clean.match(/R\$\s*([\d.,]+)/i);
  if (currencyMatch) return `R$ ${currencyMatch[1]}`;
  return hasCopyableCode ? 'CUPOM' : 'OFERTA';
}






