import React, { memo, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, Copy, ExternalLink, Flame, LoaderCircle, Sparkles, Ticket, MessageCircle, X } from 'lucide-react';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { BannerRenderer } from '@/src/components/BannerRenderer';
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

function normalizeKey(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function platformMatches(selectedPlatform: string | null | undefined, storeName: string | null | undefined) {
  const selected = normalizeKey(selectedPlatform);
  const store = normalizeKey(storeName);
  if (!selected) return true;
  if (!store) return false;
  if (selected === store) return true;

  const aliasMap: Record<string, string[]> = {
    amazon: ['amazon'],
    shopee: ['shopee'],
    magalu: ['magalu', 'magazine luiza', 'magazineluiza'],
    'mercado livre': ['mercado livre', 'mercadolivre'],
    'c&a': ['c&a', 'cea', 'c e a'],
    kabum: ['kabum', 'ka bum'],
    aliexpress: ['aliexpress', 'ali express'],
  };

  const selectedAliases = aliasMap[selected] || [selected];
  const storeAliases = aliasMap[store] || [store];
  return selectedAliases.some((alias) => storeAliases.includes(alias));
}

function getSafePrice(value: number | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isCodeCoupon(code: string) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

function formatCouponBenefit(rawBenefit: string, hasCopyableCode: boolean) {
  const clean = String(rawBenefit || '').replace(/\s+/g, ' ').trim();
  const percentMatch = clean.match(/(\d{1,3})\s*%/);
  if (percentMatch) return `${percentMatch[1]}% OFF`;
  const currencyMatch = clean.match(/R\$\s*([\d.,]+)/i);
  if (currencyMatch) return `R$ ${currencyMatch[1]}`;
  return hasCopyableCode ? 'CUPOM' : 'OFERTA';
}

const SpotlightDealCard = memo(function SpotlightDealCard({ product, showBadge = true }: { product: Product; showBadge?: boolean }) {
  return (
    <Link to={getProductPath(product)} className="ui-card block min-h-[18.5rem] overflow-hidden rounded-none md:rounded-[14px] border border-slate-200 transition-all hover:shadow-md">
      <div className="p-3.5 md:grid md:min-h-[18.5rem] md:grid-cols-[0.92fr_1.08fr] md:gap-4 md:p-3.5">
        <div className="bg-white mb-3 flex h-[180px] md:h-[240px] items-center justify-center overflow-hidden p-2 md:mb-0 md:p-3">
          <img
            src={resolveImageUrl(product.image_url)}
            alt={product.name}
            className="h-full w-full object-contain max-h-full"
            loading="eager"
            decoding="async"
            fetchPriority="high"
          />
        </div>

        <div className="min-w-0 space-y-2.5 text-center md:flex md:min-h-[186px] md:flex-col md:text-left">
          {showBadge && (
            <div className="inline-flex w-fit items-center gap-2 rounded-md bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-orange-600 border border-orange-100">
              <Sparkles size={12} fill="currentColor" />
              Seleção Especial
            </div>
          )}
          <h3 className="font-display line-clamp-3 capitalize text-[1.16rem] md:min-h-[5.5rem] md:text-[1.7rem] leading-[1.05] font-semibold tracking-tight text-slate-900">
            {product.name}
          </h3>
          <div className="flex items-end justify-center gap-0.5 md:mt-auto md:justify-start">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">R$</span>
            <span className="text-[1.9rem] md:text-[2.2rem] leading-none font-semibold tracking-tight text-slate-900">
              {formatPrice(product.price)}
            </span>
          </div>
          <div className="flex items-baseline justify-center gap-1.5 md:justify-start">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] leading-none text-slate-400">Vendido por</div>
            <div className="text-sm font-semibold leading-none capitalize text-slate-900">{product.platform}</div>
          </div>
          <div className="flex justify-center md:justify-start">
            <div className="ui-btn-primary w-fit flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]">
              <span className="leading-none">Ver oferta</span>
              <ArrowRight size={14} className="block shrink-0" />
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
});

const QuickDealCard = memo(function QuickDealCard({ product }: { product: Product }) {
  return (
    <Link
      to={getProductPath(product)}
      className="ui-card group flex h-full min-h-[88px] items-center gap-2.5 p-2.5 rounded-none md:rounded-[12px] transition-all"
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white p-0.5">
        <img src={resolveImageUrl(product.image_url)} alt={product.name} className="h-full w-full object-contain" loading="eager" decoding="async" fetchPriority="high" sizes="56px" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 capitalize text-[12px] font-semibold leading-snug text-slate-900 group-hover:text-slate-700">
          {product.name}
        </h3>
        <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">R$</span>
              <span className="text-[1.3rem] leading-none font-semibold tracking-tight text-slate-900">
                {formatPrice(product.price)}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400 shrink-0">Vendido por</span>
              <span className="text-[12px] font-semibold leading-none capitalize text-slate-900 truncate">{product.platform}</span>
            </div>
          </div>
          <span className="ui-btn-primary inline-flex flex-nowrap whitespace-nowrap px-4 py-2 text-[12px]">
            Ver oferta
            <ArrowRight size={14} className="block shrink-0" />
          </span>
        </div>
      </div>
    </Link>
  );
});


export const HomeEditorial = memo(function HomeEditorial({
  products,
  loading,
  loadingMore,
  feedPage,
  searchQuery,
  featuredCoupons,
  coupons,
  availablePlatforms,
  selectedPlatform,
  onPlatformSelect,
  loadMoreRef,
  renderMode = 'full',
}: HomeEditorialProps) {
  const [selectedFeaturedCoupon, setSelectedFeaturedCoupon] = useState<any | null>(null);
  const [featuredCouponCopied, setFeaturedCouponCopied] = useState(false);
  const [feedMode, setFeedMode] = useState<'offers' | 'coupons'>('offers');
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

  const spotlight = useMemo(() => {
    const HERO_MAX_PRICE = 3999;
    const preferred = visibleProducts.find((product) => {
      const price = getSafePrice(product?.price);
      return price > 0 && price <= HERO_MAX_PRICE;
    });
    return preferred || visibleProducts[0];
  }, [visibleProducts]);

  const quickPicks = useMemo(() => {
    const HERO_MAX_PRICE = 3999;
    const spotlightId = spotlight?.id;

    const affordable = visibleProducts.filter((product) => {
      if (!product || product.id === spotlightId) return false;
      const price = getSafePrice(product?.price);
      return price > 0 && price <= HERO_MAX_PRICE;
    });

    if (affordable.length >= 2) return affordable.slice(0, 2);

    const fallback = visibleProducts.filter((product) => product?.id !== spotlightId);
    return fallback.slice(0, 2);
  }, [spotlight?.id, visibleProducts]);
  const heroUsedIds = useMemo(() => {
    return new Set([spotlight, ...quickPicks].filter(Boolean).map((item) => item.id));
  }, [quickPicks, spotlight]);

  const feedProducts = useMemo(() => {
    const remainingProducts = visibleProducts.filter((product) => !heroUsedIds.has(product.id));

    if (!isFilteredMode) return remainingProducts;

    // In filtered mode we avoid repeating hero items in the feed whenever possible.
    // If the store has too few products, fall back to the full list so the section does not look empty.
    return remainingProducts.length > 0 ? remainingProducts : visibleProducts;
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
  const showCouponsInFeed = feedMode === 'coupons' && !isSearchMode;
  const feedCoupons = useMemo(() => {
    const normalizedSearch = normalizeKey(searchQuery);
    const base = Array.isArray(coupons) ? coupons : [];

    return base.filter((coupon) => {
      const storeName = coupon?.store || coupon?.platform || '';
      const couponType = normalizeKey(coupon?.coupon_type || (isCodeCoupon(coupon?.code || '') ? 'coupon' : 'offer'));
      if (couponType !== 'coupon') return false;
      if (!platformMatches(selectedPlatform, storeName)) return false;
      if (!normalizedSearch) return true;

      const haystack = normalizeKey([
        coupon?.title,
        coupon?.description,
        coupon?.code,
        coupon?.discount_value,
        storeName,
      ].filter(Boolean).join(' '));
      return haystack.includes(normalizedSearch);
    });
  }, [coupons, searchQuery, selectedPlatform]);

  const openFeaturedCouponStore = () => {
    if (!selectedFeaturedCoupon?.id) return;
    window.open(`/r/${selectedFeaturedCoupon.id}`, '_blank', 'noopener,noreferrer');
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
    <div className="w-full space-y-0 md:space-y-8">
      {showHero && !isSearchMode && (
        <section className="ui-card ui-hero-hybrid overflow-hidden rounded-none md:rounded-[32px]">
          <div className="md:hidden space-y-4 px-0 py-0">
            <div className="space-y-3 bg-white p-6">
              <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                <Sparkles size={14} className="text-[var(--color-promo)]" />
                Achados em alta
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
              <div className="flex justify-center">
                <span className="inline-flex items-center rounded-full bg-[var(--color-primary-soft)] px-4 py-2 text-center text-[11px] font-semibold text-[var(--color-primary-deep)]">
                  Ofertas e cupons atualizados ao longo do dia
                </span>
              </div>
            </div>

            <BannerRenderer
              position="hero_feature"
              className="w-full h-auto rounded-none border-none shadow-none"
            />

            {loading ? (
              <div className="h-[18rem] animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
            ) : spotlight ? (
              <div className="space-y-5" id="quentes-agora">
                <div className="flex items-center justify-between px-5 md:px-0">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-600">
                      O que há de melhor
                    </div>
                    <div className="display-section text-[1.2rem] font-black text-slate-950">Bombando agora</div>
                  </div>
                  <div className="rounded-md bg-orange-50 p-2 text-orange-500 shadow-sm border border-orange-100">
                    <Flame size={18} fill="currentColor" />
                  </div>
                </div>
                <SpotlightDealCard product={spotlight} />
                {quickPicks.length > 0 && (
                  <div className="grid grid-cols-1 gap-4">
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

          <div className="hidden md:grid items-stretch gap-8 md:gap-12 px-0 py-4 md:grid-cols-2">
            <div className="order-1 flex h-full min-h-[34rem] flex-col gap-5 rounded-[14px] border border-slate-200 bg-white px-5 py-5 shadow-[0_4px_14px_rgba(15,23,42,0.05)]">
              <div className="relative">
                <div className="pointer-events-none absolute inset-x-8 -bottom-3 h-24 rounded-full bg-[rgba(37,99,235,0.10)] blur-3xl" />
                <div className="relative w-full max-w-[32rem] mx-auto overflow-hidden rounded-none md:rounded-[12px]">
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-32 bg-[linear-gradient(90deg,rgba(255,255,255,0)_0%,rgba(248,251,255,0.9)_100%)]" />
                  <BannerRenderer
                    position="hero_feature"
                    className="aspect-[16/6.8] rounded-none md:rounded-[12px] border border-slate-200 shadow-[0_6px_18px_rgba(18,34,65,0.08)]"
                  />
                </div>
              </div>

              <div className="w-full space-y-4">
                <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
                  <Sparkles size={14} className="text-[var(--color-promo)]" />
                  Ofertas verificadas
                </div>

                <div className="space-y-3 pb-4">
                  <h1 className="display-hero max-w-[18ch] text-[1.7rem] md:text-[2.35rem] xl:text-[2.55rem] text-slate-950">
                    As melhores ofertas do dia,
                    <br />
                    em um só lugar.
                  </h1>
                  <p className="text-lead-muted max-w-[50ch] text-[13px] leading-[1.65] md:text-[15px]">
                    Encontre promoções verificadas, filtre por loja e acesse rápido a página oficial da oferta.
                  </p>
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between gap-4 rounded-[10px] border border-[#e8eef5] bg-white/75 px-4 py-3 backdrop-blur-sm">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Vitrine em destaque</div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">Espaço pronto para receber mais promoções em sequência</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="h-2.5 w-7 rounded-full bg-[var(--color-cta)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                </div>
              </div>
            </div>

            <div className="order-2 flex h-full min-h-[34rem] flex-col px-0" id="quentes-agora">
              <div className="mb-2.5 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-600">
                    O que há de melhor
                  </div>
                  <div className="display-section text-[1.15rem] font-black text-slate-950">Bombando agora</div>
                </div>
                <div className="rounded-md bg-orange-50 p-2 text-orange-500 shadow-sm border border-orange-100">
                  <Flame size={18} fill="currentColor" />
                </div>
              </div>

              {loading ? (
                <div className="flex h-full flex-col space-y-3">
                  <div className="h-[18rem] animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                  <div className="mt-auto grid gap-3">
                    {[0, 1].map((item) => (
                      <div key={item} className="h-24 animate-pulse rounded-lg border border-[#ececec] bg-[#f1f1f1]" />
                    ))}
                  </div>
                </div>
              ) : spotlight ? (
                <div className="flex h-full flex-1 flex-col space-y-3">
                  <SpotlightDealCard product={spotlight} />
                  <div className="mt-auto hidden md:grid gap-2.5">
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

      {showMobileSections && !isSearchMode && (
        loading && products.length === 0 ? (
          <section className="ui-community-strip mb-6 px-5 py-4 text-white lg:hidden">
            <div className="flex min-h-[13rem] flex-col items-center justify-center gap-3 text-center">
              <LoaderCircle size={24} className="animate-spin text-white" />
              <div className="text-sm font-semibold text-white">Carregando destaques</div>
              <div className="text-xs text-white/80">Preparando ofertas e atalhos da comunidade</div>
            </div>
          </section>
        ) : (
          <section className="ui-community-strip mb-6 px-5 py-4 md:px-6 md:py-5 text-white lg:hidden">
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
                    Cupons, promoções relâmpago e links rápidos enviados direto na comunidade da RedeBrasil Ofertas.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  void openWhatsappGroupDirect();
                }}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[var(--color-primary-deep)] shadow-[0_12px_30px_rgba(10,26,68,0.24)]"
              >
                Entrar no grupo
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        )
      )}

      {showFeed && (
      <section className="min-w-0 space-y-2 md:space-y-5 pt-8 md:pt-0" id="feed-ofertas">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between px-5 md:px-0">
            <div className="space-y-3">
              <h2 className="display-section text-[1.28rem] md:text-[1.7rem] text-slate-950">
                {isSearchMode
                  ? `Resultados para "${searchQuery.trim()}"`
                  : showCouponsInFeed
                    ? 'Cupons de hoje'
                    : 'Ofertas de hoje'}
              </h2>
              {!isSearchMode && availablePlatforms.length > 0 && (
                <div id="lojas-em-alta-mobile" className="space-y-2 md:hidden">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                      Lojas em alta
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedMode((prev) => (prev === 'offers' ? 'coupons' : 'offers'))}
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-700"
                    >
                      {showCouponsInFeed ? 'Ofertas' : 'Cupons'}
                      <Ticket size={13} />
                    </button>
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
                    {availablePlatforms.map((platform) => (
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
              {!isSearchMode && availablePlatforms.length > 0 && (
                <div id="lojas-em-alta" className="space-y-1.5 hidden md:block">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    Filtrar por loja
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPlatformSelect?.(null)}
                      className={`ui-chip px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                        !selectedPlatform ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f2f6ff]'
                      }`}
                    >
                      Todas
                    </button>
                    {availablePlatforms.map((platform) => (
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
            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFeedMode((prev) => (prev === 'offers' ? 'coupons' : 'offers'))}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 hover:bg-slate-50"
              >
                {showCouponsInFeed ? 'Ver ofertas' : 'Ver cupons'}
                <Ticket size={14} />
              </button>
            </div>
          </div>

          {showCouponsInFeed ? (
            feedCoupons.length > 0 ? (
              <div className="space-y-3">
                {feedCoupons.map((coupon) => (
                  <CouponCard key={coupon.id} coupon={coupon} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#d9d9d9] bg-[#f4f4f4] p-6 text-sm text-slate-500">
                Nenhum cupom encontrado agora.
              </div>
            )
          ) : loading ? (
            <div className="grid gap-4" style={{ contentVisibility: 'auto', containIntrinsicSize: '1200px' }}>
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-xl border border-[#ececec] bg-white" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4" style={{ contentVisibility: 'auto', containIntrinsicSize: '1200px' }}>
              {visibleFeedProducts.map((product, index) => (
                <ProductListCard
                  key={product.id}
                  product={product}
                  ctaLabel="Ver oferta"
                  prioritizeImage={index < 4}
                />
              ))}
            </div>
          )}

          <div ref={showCouponsInFeed ? undefined : loadMoreRef} className="py-4">
            {!showCouponsInFeed && loadingMore && (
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
});
