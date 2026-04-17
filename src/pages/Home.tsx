import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Product } from '@/src/types';
import { useInView } from 'react-intersection-observer';
import { HomeEditorial } from '@/src/components/home/HomeEditorial';
import { Sidebar } from '@/src/components/Sidebar';
import { DynamicSection } from '@/src/components/home/DynamicSections';
import { useVisitorId } from '@/src/hooks/useVisitorId';
import { TrendingUp, Zap, MousePointer2, ChevronRight, Smartphone, Home as HomeIcon, Shirt, Sparkles, Gamepad2, Bike, Car, Baby, Utensils } from 'lucide-react';
import useSWR from 'swr';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar dados da home');
  return await res.json();
};

interface HomeProps {
  searchQuery?: string;
  selectedPlatform?: string | null;
  onPlatformSelect?: (platform: string | null) => void;
}

declare global {
  interface Window {
    __PRELOADED_STATE__?: {
      homeProducts?: Product[];
    };
  }
}

function normalizePlatformKey(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function toTitleCase(value: string) {
  return value
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function canonicalizeStoreName(rawValue: string | null | undefined) {
  const normalized = normalizePlatformKey(rawValue);
  if (!normalized) return null;
  if (
    normalized.startsWith('awin-') ||
    normalized.startsWith('awin_') ||
    normalized.startsWith('awin ') ||
    normalized === 'aliexpress' ||
    normalized === 'ali express'
  ) {
    return null;
  }

  const aliasMap: Record<string, string> = {
    amazon: 'Amazon',
    shopee: 'Shopee',
    magalu: 'Magalu',
    'magazine luiza': 'Magalu',
    magazineluiza: 'Magalu',
    'mercado livre': 'Mercado Livre',
    mercadolivre: 'Mercado Livre',
    'c&a': 'C&A',
    'c e a': 'C&A',
    cea: 'C&A',
    kabum: 'Kabum',
    'ka bum': 'Kabum',
    samsung: 'Samsung',
  };

  return aliasMap[normalized] || toTitleCase(String(rawValue || '').trim());
}

function iconDomainForStore(storeName: string) {
  const normalized = normalizePlatformKey(storeName);
  const domains: Record<string, string> = {
    amazon: 'amazon.com.br',
    shopee: 'shopee.com.br',
    magalu: 'magazineluiza.com.br',
    'mercado livre': 'mercadolivre.com.br',
    'c&a': 'cea.com.br',
    kabum: 'kabum.com.br',
    samsung: 'samsung.com.br',
  };
  const known = domains[normalized];
  if (known) return known;
  const fallback = normalized.replace(/[^a-z0-9]+/g, '');
  return fallback ? `${fallback}.com` : 'example.com';
}

function balanceProductsByPlatform(products: Product[]) {
  const grouped = new Map<string, Product[]>();
  const fallbackKey = 'outros';

  for (const product of products) {
    const key = normalizePlatformKey(product.platform) || fallbackKey;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key)!.push(product);
  }

  const orderedPlatforms = Array.from(grouped.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .map(([key]) => key);

  const balanced: Product[] = [];
  const state = new Map(Array.from(grouped.entries()).map(([k, v]) => [k, [...v]]));

  while (orderedPlatforms.some((key) => (state.get(key)?.length || 0) > 0)) {
    for (const key of orderedPlatforms) {
      const bucket = state.get(key);
      if (bucket?.length) {
        balanced.push(bucket.shift()!);
      }
    }
  }

  return balanced;
}

export function Home({ searchQuery = '', selectedPlatform = null, onPlatformSelect }: HomeProps) {
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [lastAppliedPlatform, setLastAppliedPlatform] = useState<string | null>(null);
  const [shouldFetchPlatforms, setShouldFetchPlatforms] = useState(true);
  const location = useLocation();
  const pageSize = 20;

  const { ref: loadMoreRef, inView } = useInView({
    threshold: 0,
    rootMargin: '400px',
  });

  const visitorId = useVisitorId();
  const isHomeMode = !searchQuery && !selectedPlatform;

  const { data: homeData, isLoading: homeLoading } = useSWR(
    `/api/home-dynamic?lite=1&visitor_id=${visitorId || ''}`,
    fetcher,
    { 
        revalidateOnFocus: false, 
        revalidateOnReconnect: false,
        dedupingInterval: 120000,
        keepPreviousData: true
    }
  );

  const { data: platformsList } = useSWR('/api/platforms', fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 900000,
  });

  const { data: productsData, isLoading: productsLoading } = useSWR(
    isHomeMode
      ? null
      : `/api/products?platform=${encodeURIComponent(selectedPlatform || 'null')}&search=${encodeURIComponent(searchQuery.trim())}&limit=${pageSize}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 10000,
    }
  );

  const products = useMemo(() => Array.isArray(allProducts) ? allProducts : [], [allProducts]);

  useEffect(() => {
    if (inView && hasMore && !productsLoading && allProducts.length > 0 && nextCursor && nextCursor !== cursor) {
      setCursor(nextCursor);
      setPage((prev) => prev + 1);
    }
  }, [inView, hasMore, productsLoading, allProducts.length, nextCursor, cursor]);

  useEffect(() => {
    setPage(1);
    setCursor(null);
    setNextCursor(null);
    setAllProducts([]);
    setHasMore(true);
  }, [selectedPlatform, searchQuery]);

  useEffect(() => {
    if (productsData?.data) {
      if (!cursor) {
        setAllProducts(productsData.data);
      } else {
        setAllProducts((prev) => {
          const combined = [...prev, ...productsData.data];
          return Array.from(new Map(combined.map((p) => [p.id, p])).values());
        });
      }
      const apiNextCursor = typeof productsData?.next_cursor === 'string' ? productsData.next_cursor : null;
      setNextCursor(apiNextCursor);
      setHasMore(Boolean(productsData.has_more && apiNextCursor));
    }
  }, [productsData, cursor, pageSize]);

  useEffect(() => {
    const feed = homeData?.feed || homeData?.trending;
    if (feed && isHomeMode && page === 1) {
      setAllProducts(balanceProductsByPlatform(feed));
      setHasMore(false);
    }
  }, [homeData, isHomeMode, page]);

  const loading = (productsLoading || homeLoading) && page === 1 && products.length === 0;
  const loadingMore = productsLoading && page > 1;

  useEffect(() => {
    if (location.state?.platform !== undefined && onPlatformSelect) {
      onPlatformSelect(location.state.platform);
      setLastAppliedPlatform(location.state.platform);
      window.history.replaceState({}, document.title);
    }
  }, [location.state, onPlatformSelect]);

  useEffect(() => {
    if (selectedPlatform === lastAppliedPlatform && selectedPlatform !== null) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLastAppliedPlatform(null);
    }
  }, [selectedPlatform, lastAppliedPlatform]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const response = await fetch('/api/public-coupons?type=all&limit=80');
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'Falha ao carregar cupons.');
        if (!cancelled) setCoupons(Array.isArray(payload?.coupons) ? payload.coupons : []);
      } catch (_error) {
        if (!cancelled) setCoupons([]);
      }
    };

    // Defer coupon fetch to free bandwidth for the first product feed payload.
    const delayId = window.setTimeout(() => {
      void run();
    }, 700);

    return () => {
      cancelled = true;
      window.clearTimeout(delayId);
    };
  }, []);

  const featuredCoupons = useMemo(() => coupons.slice(0, 3), [coupons]);

  const availablePlatforms = useMemo(() => {
    const rawSources: string[] = [];
    if (Array.isArray(platformsList)) {
      rawSources.push(...platformsList.map((item) => String(item || '')));
    }
    rawSources.push(...products.map((item) => String(item?.platform || '')));

    const canonicalStores = Array.from(
      new Set(
        rawSources
          .map((raw) => canonicalizeStoreName(raw))
          .filter((value): value is string => Boolean(value)),
      ),
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    return canonicalStores.map((name) => ({
      name,
      icon: `https://www.google.com/s2/favicons?domain=${iconDomainForStore(name)}&sz=32`,
    }));
  }, [platformsList, products]);

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Rede Brasil Ofertas',
    url: typeof window !== 'undefined' ? window.location.origin : '',
  };
  const isFilteredView = Boolean(searchQuery.trim() || selectedPlatform);
  const canonicalHomeUrl = `${window.location.origin}/`;
  const topProductsSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Ofertas em destaque',
    itemListElement: products.slice(0, 12).map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.name,
      url: `${window.location.origin}/${product.slug || product.id}`,
    })),
  };

  return (
    <div className="w-full">
      <Helmet>
        <title>Rede Brasil Ofertas - Promoções, Cupons e Ofertas da Shopee, Amazon e ML</title>
        <meta
          name="description"
          content="Sua central de economia! Encontre as melhores promoções, cupons de desconto e ofertas reais da Shopee, Amazon e Mercado Livre."
        />
        <link rel="canonical" href={canonicalHomeUrl} />
        <meta name="robots" content={isFilteredView ? 'noindex,follow' : 'index,follow,max-image-preview:large'} />
        <meta property="og:url" content={canonicalHomeUrl} />
        <script type="application/ld+json">{JSON.stringify(websiteSchema)}</script>
        {!isFilteredView ? <script type="application/ld+json">{JSON.stringify(topProductsSchema)}</script> : null}
      </Helmet>
      {/* MAIN LAYOUT CONTAINER */}
      <div className="max-w-[1440px] mx-auto px-0 md:px-8 space-y-8 md:space-y-12">
        {/* HERO - MOVED OUTSIDE GRID FOR FULL ALIGNMENT */}
        {!searchQuery && !selectedPlatform && (
          <HomeEditorial
            products={products}
            loading={loading}
            loadingMore={loadingMore}
            feedPage={page}
            searchQuery={searchQuery}
            featuredCoupons={featuredCoupons}
            coupons={coupons}
            availablePlatforms={availablePlatforms}
            selectedPlatform={selectedPlatform}
            onPlatformSelect={onPlatformSelect}
            loadMoreRef={loadMoreRef}
            renderMode="hero"
          />
        )}

        {!isFilteredView ? (
          <section className="ui-card p-6 md:p-8 rounded-[24px] bg-white border-none shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl md:text-lg font-bold text-slate-900">Explore por categoria</h2>
            </div>
            
            <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar md:flex-wrap md:overflow-visible">
              {PRODUCT_CATEGORIES.map((category) => {
                const Icon = {
                  'Eletrônicos': Smartphone,
                  'Casa e Decoração': HomeIcon,
                  'Moda e Acessórios': Shirt,
                  'Beleza e Saúde': Sparkles,
                  'Brinquedos e Hobbies': Gamepad2,
                  'Esportes e Lazer': Bike,
                  'Automotivo': Car,
                  'Bebês': Baby,
                  'Alimentos e Bebidas': Utensils
                }[category] || ChevronRight;

                return (
                  <a
                    key={category}
                    href={`/categoria/${getCategorySlug(category)}`}
                    className="group shrink-0 min-w-[140px] md:min-w-0 rounded-2xl border border-slate-100 bg-slate-50/50 px-4 py-3 hover:bg-blue-50 hover:border-blue-100 transition-all md:rounded-full md:px-5 md:py-2"
                  >
                    <div className="flex items-center gap-3">
                      <Icon size={18} className="text-blue-600 shrink-0" />
                      <div className="text-sm md:text-xs font-semibold text-slate-700 group-hover:text-blue-700 whitespace-nowrap">{category}</div>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* MAIN LAYOUT GRID FOR FEED AND SIDEBAR */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-8 md:gap-12 items-start">

          {/* FEED SECTION */}
          <div className="min-w-0">
            <HomeEditorial
              products={products}
              loading={loading}
              loadingMore={loadingMore}
              feedPage={page}
              searchQuery={searchQuery}
              featuredCoupons={featuredCoupons}
              coupons={coupons}
              availablePlatforms={availablePlatforms}
              selectedPlatform={selectedPlatform}
              onPlatformSelect={onPlatformSelect}
              loadMoreRef={loadMoreRef}
              renderMode="feed"
            />
          </div>

          {/* SIDEBAR */}
          <aside className="hidden lg:block min-w-0 h-full">
            <div className="sticky top-24">
              <Sidebar />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
