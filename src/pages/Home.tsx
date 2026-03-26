import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { ShoppingBag, Flame, Clock, MessageSquare, Star, Ticket, ChevronRight, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ProductListCard } from '@/src/components/ProductListCard';
import { BannerRenderer } from '@/src/components/BannerRenderer';
import useSWR from 'swr';

const fetcher = async (url: string) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API down locally');
    return await res.json();
  } catch (err) {
    console.log('⚡ Fallback Local ativado para:', url);
    // Extrai o path
    const path = url.split('?')[0];
    
    // Tratativa para produtos
    if (path === '/api/products') {
      const urlObj = new URL(url, window.location.origin);
      const platform = urlObj.searchParams.get('platform');
      
      let query = supabase.from('products').select('*');
      if (platform && platform !== 'null') {
        // Busca ignorando case para Shopee/shopee/SHOPEE
        query = query.ilike('platform', platform);
      }
      
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(100);
        
      if (error) throw error;
      return { data: data || [] };
    }
    
    // Tratativa para plataformas disponíveis
    if (path === '/api/platforms') {
      const { data, error } = await supabase.from('products').select('platform');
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
  const location = useLocation();

  // Using SWR for automated caching and background revalidation
  const { data: productsData, error: productsError, isLoading: productsLoading } = useSWR(
    `/api/products?platform=${selectedPlatform || 'null'}`,
    fetcher,
    {
      revalidateOnFocus: true,
      revalidateOnMount: true,
      refreshInterval: 30000, // Atualiza a cada 30 segundos para pegar novos posts do bot
      dedupingInterval: 5000, 
    }
  );

  // Fetch available platforms dynanically to only show those with products
  const { data: platformsList } = useSWR('/api/platforms', fetcher);

  const products = productsData?.data || [];
  const loading = productsLoading;

  useEffect(() => {
    if (location.state?.platform !== undefined && onPlatformSelect) {
      onPlatformSelect(location.state.platform);
      window.history.replaceState({}, document.title);
    }
  }, [location.state, onPlatformSelect]);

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
      { name: 'AliExpress', icon: 'https://www.google.com/s2/favicons?domain=aliexpress.com&sz=32' },
      { name: 'Magalu', icon: 'https://www.google.com/s2/favicons?domain=magazineluiza.com.br&sz=32' },
      { name: 'Samsung', icon: 'https://www.google.com/s2/favicons?domain=samsung.com.br&sz=32' },
    ];

    if (!platformsList || !Array.isArray(platformsList)) return [];
    return allPlatforms.filter(p => platformsList.includes(p.name));
  }, [platformsList]);

  const filteredProducts = useMemo(() => {
    if (!products) return [];
    return products.filter((product: Product) => {
      const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           product.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    });
  }, [products, searchQuery]);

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
            !selectedPlatform ? 'bg-primary border-primary text-gray-900 shadow-sm' : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200'
          }`}
        >
          Todas as Lojas
        </button>
        {availablePlatforms.map((platform) => (
          <button
            key={platform.name}
            onClick={() => onPlatformSelect?.(platform.name)}
            className={`h-9 inline-flex items-center justify-center gap-2 px-4 rounded-full font-bold text-[10px] uppercase whitespace-nowrap transition-all border ${
              selectedPlatform === platform.name ? 'bg-primary border-primary text-gray-900 shadow-sm' : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200'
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
                    <p className="text-sm font-bold text-gray-900 line-clamp-1 mb-2 group-hover/coupon:text-primary-dark transition-colors">
                      {coupon.description}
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
