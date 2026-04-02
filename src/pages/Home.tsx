import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { 
  ShoppingBag, Flame, Clock, MessageSquare, Star, Ticket, ChevronRight, Loader2,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useInView } from 'react-intersection-observer';
import { ProductListCard } from '@/src/components/ProductListCard';
import { BannerRenderer } from '@/src/components/BannerRenderer';
import { HomeEditorial } from '@/src/components/home/HomeEditorial';
import { Sidebar } from '@/src/components/Sidebar';
import useSWR from 'swr';

const fetcher = async (url: string) => {
  const normalizeCategoryValue = (value: string) =>
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' e ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-+/g, '-');

    const platformPatterns = (input: string) => {
      const value = String(input || '').toLowerCase().trim();
      if (!value) return [];
      const map: Record<string, string> = {
        amazon: '%amazon%',
        shopee: '%shopee%',
        'c&a': '%c&a%',
        'cea': '%cea%',
        'c a': '%c&a%',
        'mercado livre': '%mercado%',
        aliexpress: '%ali%',
        magalu: '%mag%',
        samsung: '%samsung%',
      };
      return map[value] || `%${value}%`;
    };

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API down locally');
    return await res.json();
  } catch (err) {
    console.log('⚡ Fallback Local ativado para:', url);
    const urlObj = new URL(url, window.location.origin);
    const path = urlObj.pathname;
    
    if (path === '/api/products') {
      const platform = urlObj.searchParams.get('platform');
      const category = String(urlObj.searchParams.get('category') || '').trim();
      const search = String(urlObj.searchParams.get('search') || '').trim();
      const page = parseInt(urlObj.searchParams.get('page') || '1');
      const limit = parseInt(urlObj.searchParams.get('limit') || '20');
      const offset = (page - 1) * limit;
      
      let query = supabase.from('products').select('id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,created_at');
      if (platform && platform !== 'null') {
        const pattern = platformPatterns(platform);
        query = query.ilike('platform', pattern);
      }
      if (search) {
        const searchPattern = `%${search}%`;
        query = query.or(
          `name.ilike.${searchPattern},category.ilike.${searchPattern},platform.ilike.${searchPattern}`
        );
      }
      
      let orderedQuery = query.order('created_at', { ascending: false });
      if (!category) {
        orderedQuery = orderedQuery.range(offset, offset + limit - 1);
      } else {
        orderedQuery = orderedQuery.range(0, Math.max(limit * 10, 40) - 1);
      }

      const { data, error } = await orderedQuery;
        
      if (error) throw error;
      const filteredData = category
        ? (data || [])
            .filter((item) => normalizeCategoryValue(item.category) === category)
            .slice(offset, offset + limit)
        : (data || []);
      return { data: filteredData, count: filteredData.length };
    }
    
    if (path === '/api/platforms') {
      const { data, error } = await supabase.from('products').select('platform').not('platform', 'is', null);
      if (error) throw error;
      const validPlatforms = data?.map(p => p.platform).filter(Boolean) || [];
      return [...new Set(validPlatforms)];
    }
    
    return null;
  }
};

interface HomeProps {
  searchQuery?: string;
  selectedPlatform?: string | null;
  onPlatformSelect?: (platform: string | null) => void;
}

export function Home({ searchQuery = '', selectedPlatform = null, onPlatformSelect }: HomeProps) {
  const [featuredCoupons, setFeaturedCoupons] = useState<any[]>([]);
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

  // Load next page when in view
  useEffect(() => {
    if (inView && hasMore && !productsLoading && allProducts.length > 0) {
      setPage(prev => prev + 1);
    }
  }, [inView, hasMore, productsLoading]);

  // Reset pagination when platform changes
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
        setAllProducts(prev => {
          const combined = [...prev, ...productsData.data];
          return Array.from(new Map(combined.map(p => [p.id, p])).values());
        });
      }
      
      setHasMore(productsData.data.length >= pageSize);
    }
  }, [pageSize, productsData, page]);

  const { data: platformsList } = useSWR('/api/platforms', fetcher);

  const products = allProducts;
  const loading = productsLoading && page === 1;
  const loadingMore = productsLoading && page > 1;
  const USE_HOME_REBRAND = true;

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
      const { data } = await supabase.from('coupons').select('*').limit(3).order('created_at', { ascending: false });
      if (data) setFeaturedCoupons(data);
    }
    fetchCoupons();
  }, []);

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

    const platformSet = new Set<string>(['amazon', 'shopee', 'c&a', 'c & a', 'cea', 'c e a']);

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
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Rede Brasil Ofertas",
    "url": window.location.origin,
    "potentialAction": {
      "@type": "SearchAction",
      "target": `${window.location.origin}/?search={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };

  if (USE_HOME_REBRAND) {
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
          <script type="application/ld+json">
            {JSON.stringify(websiteSchema)}
          </script>
        </Helmet>
        <div className="lg:hidden">
          <HomeEditorial
            products={products}
            loading={loading}
            loadingMore={loadingMore}
            feedPage={page}
            searchQuery={searchQuery}
            featuredCoupons={featuredCoupons}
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

  return (
    <div className="flex flex-col gap-6 w-full">
      <Helmet>
        <title>Rede Brasil Ofertas - Promoções, Cupons e Ofertas da Shopee, Amazon e ML</title>
        <meta name="description" content="Sua central de economia! Encontre as melhores promoções, cupons de desconto e ofertas reais da Shopee, Amazon e Mercado Livre verificadas por especialistas. Pague menos agora!" />
        
        {/* Open Graph */}
        <meta property="og:title" content="Rede Brasil Ofertas - Promoções, Cupons e Ofertas Verificadas" />
        <meta property="og:description" content="Garimpamos as melhores ofertas da internet brasileira para você economizar de verdade. Cupons exclusivos todos os dias!" />
        <meta property="og:url" content={window.location.origin} />
        <meta property="og:image" content={`${window.location.origin}/og-image.jpg`} />
        <meta property="og:type" content="website" />

        {/* JSON-LD WebSite & SearchAction */}
        <script type="application/ld+json">
          {JSON.stringify(websiteSchema)}
        </script>
      </Helmet>

      {/* Platform Category Bar - Mobile Only */}
      <div className="flex lg:hidden items-center gap-2.5 overflow-x-auto pb-4 no-scrollbar scrollbar-hide">
        <button
          onClick={() => onPlatformSelect?.(null)}
          className={`h-9 inline-flex items-center justify-center px-5 rounded-full font-bold text-[10px] uppercase whitespace-nowrap transition-all border ${
            !selectedPlatform ? 'bg-primary border-primary text-white shadow-sm' : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200'
          }`}
        >
          Todas as Lojas
        </button>
        {availablePlatforms.map((platform) => (
          <button
            key={platform.name}
            onClick={() => onPlatformSelect?.(platform.name)}
            className={`h-9 inline-flex items-center justify-center gap-2 px-4 rounded-full font-bold text-[10px] uppercase whitespace-nowrap transition-all border ${
              selectedPlatform === platform.name ? 'bg-primary border-primary text-white shadow-sm' : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200'
            }`}
          >
            <img src={platform.icon} className="w-3.5 h-3.5 object-contain pointer-events-none" alt={platform.name} />
            <span className="leading-none">{platform.name}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6 w-full">
        {/* Featured Coupons Section */}
        {!selectedPlatform && !searchQuery && featuredCoupons.length > 0 && (
          <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 border border-gray-100 shadow-sm overflow-hidden relative group">
            <div className="absolute -right-8 -top-8 text-primary/10 rotate-12 group-hover:scale-110 transition-transform duration-700">
              <Ticket size={160} />
            </div>
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-black text-gray-900 tracking-tight flex items-center gap-2">
                  <Ticket className="text-primary-dark" size={24} />
                  Cupons em Destaque
                </h3>
                <Link to="/cupons" className="text-xs font-bold text-primary-dark flex items-center gap-1 hover:underline">
                  Ver todos <ChevronRight size={14} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {featuredCoupons.map((coupon) => (
                  <Link 
                    key={coupon.id} 
                    to="/cupons"
                    className="bg-gray-50 hover:bg-primary/5 p-4 rounded-2xl border border-transparent hover:border-primary/20 transition-all group/coupon"
                  >
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary-dark block mb-1">
                      {coupon.store || coupon.platform}
                    </span>
                    <p className="text-sm font-bold text-gray-900 line-clamp-1 mb-2 group-hover/coupon:text-primary-dark transition-colors capitalize">
                      {(coupon.description || '').toLowerCase()}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold bg-white px-2 py-1 rounded border border-gray-100">
                        {coupon.code}
                      </span>
                      <span className="text-[10px] font-black text-emerald-600">
                        {coupon.discount_value} OFF
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}



        {/* Desktop Top Feed Banner */}
        <BannerRenderer 
          position="feed_inline" 
          index={0} 
          className="hidden lg:block w-full aspect-[21/5] rounded-[2rem]" 
        />

        {loading ? (
          <div className="flex flex-col gap-6 w-full">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 animate-pulse flex gap-8">
                <div className="bg-gray-200 w-40 h-40 rounded-2xl shrink-0"></div>
                <div className="flex-grow space-y-4">
                  <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  <div className="h-10 bg-gray-200 rounded w-1/3"></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-6 w-full">
            <AnimatePresence mode="popLayout">
              {filteredProducts.map((product, idx) => (
                <React.Fragment key={product.id}>
                  {/* Injeta um Banner In-Feed a cada X produtos no Mobile, e a cada Y produtos no Desktop (compensando o index 0 já usado) */}
                  {idx > 0 && idx % 4 === 0 && (
                     <div className="w-full my-6">
                        <BannerRenderer position="feed_inline" index={idx / 4 + 1} className="aspect-[16/5] lg:aspect-[21/5] rounded-[2rem]" />
                     </div>
                  )}
                  <ProductListCard product={product} />
                </React.Fragment>
              ))}
            </AnimatePresence>
            
            {/* Infinite Scroll Trigger */}
            <div ref={loadMoreRef} className="py-20 flex flex-col items-center gap-4">
              {hasMore ? (
                <div className="flex flex-col items-center gap-3 opacity-60">
                  <div className="relative">
                    <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                    <RefreshCw className="absolute inset-0 m-auto text-primary animate-pulse" size={16} />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Carregando mais promoções...</span>
                </div>
              ) : products.length > 0 && (
                <div className="py-10 text-center opacity-40">
                  <div className="h-[1px] w-24 bg-gradient-to-r from-transparent via-slate-300 to-transparent mx-auto mb-6" />
                  <span className="text-[9px] font-black uppercase tracking-[0.4em] text-slate-600">Você chegou ao fim do estoque de hoje</span>
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && filteredProducts.length === 0 && (
          <div className="text-center py-32 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
            <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <ShoppingBag size={40} className="text-gray-300" />
            </div>
            <h3 className="text-2xl font-black text-gray-900 mb-2">Nenhum produto encontrado</h3>
            <p className="text-gray-500 max-w-md mx-auto font-medium">
              {searchQuery 
                ? `Não encontramos resultados para "${searchQuery}". Tente outros termos.`
                : "Ainda não temos ofertas nesta categoria. Volte em breve!"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
