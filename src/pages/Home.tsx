import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { ShoppingBag, Flame, Clock, MessageSquare, Star, Ticket, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Sidebar } from '@/src/components/Sidebar';
import { ProductListCard } from '@/src/components/ProductListCard';

interface HomeProps {
  searchQuery?: string;
  selectedPlatform?: string | null;
  onPlatformSelect?: (platform: string | null) => void;
}

export function Home({ searchQuery = '', selectedPlatform = null, onPlatformSelect }: HomeProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [featuredCoupons, setFeaturedCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('Destaques');
  const location = useLocation();

  const filters = [

    { name: 'Destaques', icon: <Star size={14} /> },
    { name: 'Recentes', icon: <Clock size={14} /> },
    { name: 'Quentes', icon: <Flame size={14} /> },
    { name: 'Comentadas', icon: <MessageSquare size={14} /> },
  ];

  useEffect(() => {
    if (location.state?.platform !== undefined && onPlatformSelect) {
      onPlatformSelect(location.state.platform);
      window.history.replaceState({}, document.title);
    }
  }, [location.state, onPlatformSelect]);

  useEffect(() => {
    async function fetchData() {
      const [productsRes, couponsRes] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('coupons').select('*').limit(3).order('created_at', { ascending: false })
      ]);

      if (productsRes.data) setProducts(productsRes.data);
      if (couponsRes.data) setFeaturedCoupons(couponsRes.data);
      setLoading(false);
    }

    fetchData();
  }, []);

  const availablePlatforms = useMemo(() => {
    const defaultPlatforms = [
      { name: 'Amazon', icon: 'https://www.google.com/s2/favicons?domain=amazon.com.br&sz=32' },
      { name: 'Mercado Livre', icon: 'https://www.google.com/s2/favicons?domain=mercadolivre.com.br&sz=32' },
      { name: 'Shopee', icon: 'https://www.google.com/s2/favicons?domain=shopee.com.br&sz=32' },
      { name: 'AliExpress', icon: 'https://www.google.com/s2/favicons?domain=aliexpress.com&sz=32' },
      { name: 'Magalu', icon: 'https://www.google.com/s2/favicons?domain=magazineluiza.com.br&sz=32' },
      { name: 'Samsung', icon: 'https://www.google.com/s2/favicons?domain=samsung.com.br&sz=32' },
    ];

    // Get unique platforms that have at least one product
    const platformNamesInProducts = Array.from(new Set(products.map(p => p.platform)));
    
    // Filter the default list to show only those present in products
    return defaultPlatforms.filter(p => platformNamesInProducts.includes(p.name));
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          product.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesPlatform = selectedPlatform ? product.platform === selectedPlatform : true;
      return matchesSearch && matchesPlatform;
    });
  }, [products, searchQuery, selectedPlatform]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Helmet>
        <title>RedeBrasil Ofertas | Melhores Cupons e Ofertas Shopee e Marketplace</title>
        <meta name="description" content="Economize agora na RedeBrasil! Encontre os melhores cupons de desconto e ofertas garimpadas da Shopee, Amazon e Mercado Livre em um só lugar." />
        <meta property="og:title" content="RedeBrasil Ofertas | Melhores Cupons e Promoções" />
        <meta property="og:description" content="Os menores preços da internet garimpados diariamente para você." />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="/og-image.jpg" />
      </Helmet>


      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Platform Category Bar */}
        <div className="flex items-center gap-4 overflow-x-auto pb-6 scrollbar-hide no-scrollbar">
          <button
            onClick={() => onPlatformSelect?.(null)}
            className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-sm whitespace-nowrap transition-all border-2 ${
              !selectedPlatform ? 'bg-primary border-primary shadow-lg shadow-yellow-100' : 'bg-white border-gray-100 text-gray-500 hover:border-primary/20'
            }`}
          >
            Todas as Lojas
          </button>
          {availablePlatforms.map((platform) => (
            <button
              key={platform.name}
              onClick={() => onPlatformSelect?.(platform.name)}
              className={`flex items-center gap-3 px-6 py-3 rounded-2xl font-bold text-sm whitespace-nowrap transition-all border-2 ${
                selectedPlatform === platform.name ? 'bg-primary border-primary shadow-lg shadow-yellow-100' : 'bg-white border-gray-100 text-gray-500 hover:border-primary/20'
              }`}
            >
              <img src={platform.icon} className="w-5 h-5" alt={platform.name} />
              {platform.name}
            </button>
          ))}
        </div>


        <div className="flex flex-col lg:flex-row gap-8">
          {/* Main Content Column */}
          <div className="flex-grow space-y-6">
            {/* Featured Coupons Section */}
            {!selectedPlatform && !searchQuery && featuredCoupons.length > 0 && (
              <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm overflow-hidden relative group">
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
                          {coupon.store}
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

            {/* Filter Tabs */}
            <div className="flex items-center gap-6 border-b border-gray-200 pb-4">
              {filters.map((filter) => (
                <button
                  key={filter.name}
                  onClick={() => setActiveFilter(filter.name)}
                  className={`flex items-center gap-2 text-sm font-bold transition-all relative pb-4 ${
                    activeFilter === filter.name ? 'text-primary-dark' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                  {filter.icon}
                  {filter.name}
                  {activeFilter === filter.name && (
                    <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-1 bg-primary rounded-full" />
                  )}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 animate-pulse flex gap-8">
                    <div className="bg-gray-200 w-40 h-40 rounded-2xl"></div>
                    <div className="flex-grow space-y-4">
                      <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                      <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                      <div className="h-10 bg-gray-200 rounded w-1/3"></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {filteredProducts.map((product) => (
                  <ProductListCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {!loading && filteredProducts.length === 0 && (
              <div className="text-center py-32 bg-white rounded-3xl border border-gray-100">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <ShoppingBag size={40} className="text-gray-300" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-2">Nenhum produto encontrado</h3>
                <p className="text-gray-500 max-w-md mx-auto">
                  {searchQuery 
                    ? `Não encontramos resultados para "${searchQuery}". Tente outros termos.`
                    : "Ainda não temos ofertas nesta categoria. Volte em breve!"}
                </p>
              </div>
            )}
          </div>

          {/* Sidebar Column */}
          <Sidebar />
        </div>
      </main>
    </div>
  );
}
