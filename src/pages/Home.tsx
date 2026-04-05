import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Product } from '@/src/types';
import { useInView } from 'react-intersection-observer';
import { HomeEditorial } from '@/src/components/home/HomeEditorial';
import { Sidebar } from '@/src/components/Sidebar';
import useSWR from 'swr';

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

function normalizePlatformKey(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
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
  while (orderedPlatforms.some((key) => (grouped.get(key)?.length || 0) > 0)) {
    for (const key of orderedPlatforms) {
      const bucket = grouped.get(key);
      if (bucket?.length) {
        balanced.push(bucket.shift()!);
      }
    }
  }

  return balanced;
}

export function Home({ searchQuery = '', selectedPlatform = null, onPlatformSelect }: HomeProps) {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const location = useLocation();
  const pageSize = 20;
  const [lastAppliedPlatform, setLastAppliedPlatform] = useState<string | null>(null);

  const { ref: loadMoreRef, inView } = useInView({
    threshold: 0,
    rootMargin: '400px',
  });

  const { data: productsData, isLoading: productsLoading } = useSWR(
    `/api/products?platform=${selectedPlatform || 'null'}&search=${encodeURIComponent(searchQuery.trim())}&page=${page}&limit=${pageSize}`,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 10000,
    }
  );

  useEffect(() => {
    if (inView && hasMore && !productsLoading && allProducts.length > 0) {
      setPage((prev) => prev + 1);
    }
  }, [inView, hasMore, productsLoading, allProducts.length]);

  useEffect(() => {
    setPage(1);
    setAllProducts([]);
    setHasMore(true);
  }, [selectedPlatform, searchQuery]);

  useEffect(() => {
    if (productsData?.data) {
      if (page === 1) {
        setAllProducts(productsData.data);
      } else {
        setAllProducts((prev) => {
          const combined = [...prev, ...productsData.data];
          return Array.from(new Map(combined.map((p) => [p.id, p])).values());
        });
      }

      setHasMore(Boolean(productsData.has_more ?? (productsData.data.length >= pageSize)));
    }
  }, [productsData, page, pageSize]);

  const { data: platformsList } = useSWR('/api/platforms', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 300000,
  });

  const products = useMemo(() => {
    if (selectedPlatform || searchQuery.trim()) {
      return allProducts;
    }
    return balanceProductsByPlatform(allProducts);
  }, [allProducts, searchQuery, selectedPlatform]);
  const loading = productsLoading && page === 1;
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
    async function fetchCoupons() {
      try {
        const response = await fetch('/api/public-coupons?limit=30');
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'Falha ao carregar cupons.');
        setCoupons(Array.isArray(payload?.coupons) ? payload.coupons : []);
      } catch (_error) {
        setCoupons([]);
      }
    }

    fetchCoupons();
  }, []);

  const featuredCoupons = useMemo(() => coupons.slice(0, 3), [coupons]);

  const availablePlatforms = useMemo(() => {
    const allPlatforms = [
      { name: 'Amazon', icon: 'https://www.google.com/s2/favicons?domain=amazon.com.br&sz=32' },
      { name: 'Mercado Livre', icon: 'https://www.google.com/s2/favicons?domain=mercadolivre.com.br&sz=32' },
      { name: 'Shopee', icon: 'https://www.google.com/s2/favicons?domain=shopee.com.br&sz=32' },
      { name: 'C&A', icon: 'https://www.google.com/s2/favicons?domain=cea.com.br&sz=32' },
      { name: 'AliExpress', icon: 'https://www.google.com/s2/favicons?domain=aliexpress.com&sz=32' },
      { name: 'Magalu', icon: 'https://www.google.com/s2/favicons?domain=magazineluiza.com.br&sz=32' },
      { name: 'Samsung', icon: 'https://www.google.com/s2/favicons?domain=samsung.com.br&sz=32' },
    ];

    const normalize = (value: string) =>
      String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s*&\s*/g, ' & ')
        .replace(/\s+/g, ' ')
        .trim();

    const aliasMap: Record<string, string[]> = {
      Amazon: ['amazon'],
      Shopee: ['shopee'],
      'C&A': ['c&a', 'c & a', 'cea', 'c a', 'c&a brasil', 'c e a'],
      'Mercado Livre': ['mercado livre', 'mercadolivre'],
      AliExpress: ['aliexpress', 'ali express'],
      Magalu: ['magalu', 'magazineluiza', 'magazine luiza'],
      Samsung: ['samsung'],
    };

    const platformSet = new Set<string>(['amazon', 'shopee', 'c&a', 'c & a', 'cea', 'c e a', 'magalu', 'magazineluiza', 'magazine luiza']);

    if (Array.isArray(platformsList)) {
      for (const raw of platformsList) {
        const normalized = normalize(String(raw));
        if (normalized) platformSet.add(normalized);
      }
    }

    return allPlatforms.filter((platform) =>
      aliasMap[platform.name].some((alias) => platformSet.has(alias))
    );
  }, [platformsList]);

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Rede Brasil Ofertas',
    url: window.location.origin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${window.location.origin}/?search={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <div className="w-full">
      <Helmet>
        <title>Rede Brasil Ofertas - Promoções, Cupons e Ofertas da Shopee, Amazon e ML</title>
        <meta
          name="description"
          content="Sua central de economia! Encontre as melhores promoções, cupons de desconto e ofertas reais da Shopee, Amazon e Mercado Livre."
        />
        <link rel="canonical" href={window.location.origin} />
        <meta property="og:title" content="Rede Brasil Ofertas - Promoções, Cupons e Ofertas Verificadas" />
        <meta property="og:description" content="Garimpamos as melhores ofertas da internet brasileira para você economizar de verdade." />
        <meta property="og:url" content={window.location.origin} />
        <meta property="og:type" content="website" />
        <script type="application/ld+json">{JSON.stringify(websiteSchema)}</script>
      </Helmet>

      <div className="lg:hidden">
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
          renderMode="full"
        />
      </div>

      <div className="hidden lg:block space-y-6">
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

        <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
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

          <aside className="min-w-0 h-full">
            <div className="sticky top-24">
              <Sidebar />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
