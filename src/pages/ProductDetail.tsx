import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { CheckCircle, ExternalLink, ChevronDown, ChevronUp, ChevronRight, ShoppingBag, TrendingUp } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Comments } from '@/src/components/Comments';
import { ProductListCard } from '@/src/components/ProductListCard';

export function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDescription, setShowDescription] = useState(false);
  const mainCtaRef = useRef<HTMLDivElement>(null);
  const [isMainCtaVisible, setIsMainCtaVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsMainCtaVisible(entry.isIntersecting);
      },
      { 
        threshold: 0,
        rootMargin: '-80px 0px 0px 0px' // Adjust for header
      }
    );

    if (mainCtaRef.current) {
      observer.observe(mainCtaRef.current);
    }

    return () => observer.disconnect();
  }, [loading]);

  useEffect(() => {
    async function fetchProduct() {
      if (!slug) return;
      
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('slug', slug)
        .single();

      if (error || !data) {
        navigate('/');
        return;
      }

      setProduct(data);
      setLoading(false);
      
      // Fetch Related Products
      fetchRelatedProducts(data.platform, data.id);
      
      // Track Page View
      trackEvent({
        product_id: data.id,
        event_type: 'view'
      });
    }

    async function fetchRelatedProducts(platform: string, currentId: string) {
      const { data } = await supabase
        .from('products')
        .select('*')
        .eq('platform', platform)
        .neq('id', currentId)
        .limit(3);
      
      if (data) setRelatedProducts(data);
    }

    fetchProduct();
  }, [slug, navigate]);

  const handleBuyClick = async () => {
    if (!product) return;

    // Track Click
    await trackEvent({
      product_id: product.id,
      event_type: 'click'
    });

    // Redirect to affiliate URL
    window.location.href = product.affiliate_url;
  };

  const getPlatformText = (platform: string) => {
    const p = platform.toLowerCase();
    const naPlatforms = ['shopee', 'amazon', 'magalu', 'americanas', 'casas bahia'];
    const noPlatforms = ['mercado livre', 'aliexpress', 'ponto'];
    
    if (naPlatforms.some(name => p.includes(name))) return `Ver na ${platform}`;
    if (noPlatforms.some(name => p.includes(name))) return `Ver no ${platform}`;
    return `Ver no(a) ${platform}`;
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-12 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div className="bg-gray-200 aspect-square rounded-3xl"></div>
          <div className="space-y-6">
            <div className="h-10 bg-gray-200 rounded w-3/4"></div>
            <div className="h-6 bg-gray-200 rounded w-1/4"></div>
            <div className="h-32 bg-gray-200 rounded w-full"></div>
            <div className="h-14 bg-gray-200 rounded w-full"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) return null;

  return (
    <div className="max-w-7xl mx-auto px-6 py-4 md:py-8">
      <Helmet>
        <title>{product.name} | RedeBrasilOfertas</title>
        <meta name="description" content={product.description} />
        <meta property="og:title" content={product.name} />
        <meta property="og:description" content={product.description} />
        <meta property="og:image" content={product.image_url} />
        <meta property="og:type" content="product" />
      </Helmet>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-start">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100"
        >
          <img
            src={product.image_url}
            alt={product.name}
            className="w-full h-auto rounded-2xl object-cover"
            referrerPolicy="no-referrer"
          />
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          <div>
            <span className="inline-block bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider mb-2">
              {product.platform}
            </span>
            <div className="flex flex-col gap-1">
              <span className="inline-block bg-amber-100 text-amber-700 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-tighter w-fit animate-pulse">
                🔥 Oferta por tempo limitado
              </span>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-tight">
                {product.name}
              </h1>
            </div>
          </div>

          <div className="flex items-baseline gap-3 bg-gray-50 p-3 rounded-2xl border border-gray-100">
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 font-bold uppercase tracking-tighter">Preço Especial</span>
              <span className="text-4xl font-black text-primary-dark leading-none">
                R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
            {product.old_price > product.price && (
              <div className="flex flex-col">
                <span className="text-xs text-gray-400 line-through font-medium">
                  R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded font-bold">
                  -{Math.round((1 - product.price / product.old_price) * 100)}%
                </span>
              </div>
            )}
          </div>

          {product.bullet_points && product.bullet_points.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-bold text-gray-900 uppercase text-xs tracking-widest">Benefícios</h3>
              <ul className="space-y-2">
                {product.bullet_points.map((point, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                    <CheckCircle size={18} className="text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-2" ref={mainCtaRef}>
            <button
              onClick={handleBuyClick}
              className="relative overflow-hidden w-full bg-primary text-gray-900 py-5 px-8 rounded-2xl font-black text-xl flex items-center justify-center gap-3 hover:bg-primary-dark transition-all shadow-xl shadow-yellow-100 transform hover:scale-[1.02] active:scale-[0.98] group/btn"
            >
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-shimmer" />
              <span className="relative z-10 flex items-center gap-3">
                {getPlatformText(product.platform)} <ExternalLink size={24} />
              </span>
            </button>
            <div className="mt-3 flex items-center justify-center gap-4 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
              <span className="flex items-center gap-1"><CheckCircle size={12} className="text-emerald-500" /> Link Verificado</span>
              <span className="flex items-center gap-1"><CheckCircle size={12} className="text-emerald-500" /> Compra Segura</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Collapsible Description for SEO/Curious Users */}
      <div className="mt-12 pt-8 border-t border-gray-100">
        <button
          onClick={() => setShowDescription(!showDescription)}
          className="flex items-center justify-between w-full text-left group"
        >
          <h3 className="font-bold text-gray-900 uppercase text-xs tracking-widest">
            Detalhes do Produto
          </h3>
          {showDescription ? <ChevronUp size={18} className="text-gray-400" /> : <ChevronDown size={18} className="text-gray-400" />}
        </button>
        
        <AnimatePresence>
          {showDescription && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="overflow-hidden"
            >
              <div className="pt-4">
                <p className="text-gray-600 leading-relaxed text-sm whitespace-pre-wrap">
                  {product.description}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Comments Section */}
      <Comments productId={product.id} />

      {/* Related Products Section */}
      {relatedProducts.length > 0 && (
        <div className="mt-16">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-2xl font-black text-gray-900 tracking-tight">Ofertas que você pode gostar</h3>
            <Link to="/" className="text-sm font-bold text-primary-dark flex items-center gap-1 hover:underline">
              Ver todas <ChevronRight size={16} />
            </Link>
          </div>
          <div className="space-y-6">
            {relatedProducts.map((related) => (
              <ProductListCard key={related.id} product={related} />
            ))}
          </div>
        </div>
      )}

      {/* Mobile Sticky CTA */}
      <AnimatePresence>
        {!isMainCtaVisible && (
          <motion.div 
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="md:hidden fixed bottom-0 left-0 right-0 p-4 bg-white/90 backdrop-blur-md border-t border-gray-100 z-50"
          >
            <button
              onClick={handleBuyClick}
              className="w-full bg-primary text-gray-900 py-4 px-6 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-yellow-100"
            >
              {getPlatformText(product.platform)} <ExternalLink size={20} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
