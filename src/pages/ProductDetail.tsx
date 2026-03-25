import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { trackEvent, getCookie, getUrlParam } from '@/src/lib/tracking';
import { CheckCircle, ExternalLink, ChevronDown, ChevronUp, ChevronRight, ShoppingBag, TrendingUp, Clock } from 'lucide-react';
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
  const [copiedCoupon, setCopiedCoupon] = useState(false);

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
        product: data,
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

    // Track Click (fire-and-forget for maximum speed)
    trackEvent({
      product: product,
      event_type: 'click'
    });

    // Short technical delay for browser pixel
    await new Promise(resolve => setTimeout(resolve, 200));

    // Setup affiliate URL with UTM tags
    let finalUrl = product.affiliate_url;
    const utmSource = getCookie('utm_source') || getUrlParam('utm_source');
    
    if (utmSource) {
      try {
        const urlObj = new URL(finalUrl);
        urlObj.searchParams.set('utm_source', utmSource);
        urlObj.searchParams.set('subid', utmSource);
        finalUrl = urlObj.toString();
      } catch (e) {
        // Fallback for invalid URLs
      }
    }

    // Redirect to affiliate URL
    window.location.href = finalUrl;
  };

  const handleCopyCoupon = () => {
    if (!product?.coupon_code) return;
    navigator.clipboard.writeText(product.coupon_code);
    setCopiedCoupon(true);
    setTimeout(() => setCopiedCoupon(false), 2000);
  };

  const getPlatformStyles = (platform: string) => {
    const p = platform.toLowerCase();
    if (p.includes('shopee')) return { bg: 'bg-[#ee4d2d]', text: 'text-white', hover: 'hover:bg-[#e04020]', shadow: 'shadow-orange-100' };
    if (p.includes('amazon')) return { bg: 'bg-[#232f3e]', text: 'text-white', hover: 'hover:bg-[#1a242f]', shadow: 'shadow-slate-200' };
    if (p.includes('mercado livre')) return { bg: 'bg-[#fff159]', text: 'text-[#2d3277]', hover: 'hover:bg-[#f5e640]', shadow: 'shadow-yellow-100' };
    if (p.includes('aliexpress')) return { bg: 'bg-[#ff4747]', text: 'text-white', hover: 'hover:bg-[#e63e3e]', shadow: 'shadow-red-100' };
    if (p.includes('magalu')) return { bg: 'bg-[#0086ff]', text: 'text-white', hover: 'hover:bg-[#0076e0]', shadow: 'shadow-blue-100' };
    return { bg: 'bg-primary', text: 'text-gray-900', hover: 'hover:bg-primary-dark', shadow: 'shadow-yellow-100' };
  };

  const getPlatformText = (platform: string) => {
    const p = platform.toLowerCase();
    const naPlatforms = ['shopee', 'amazon', 'magalu', 'americanas', 'casas bahia'];
    const noPlatforms = ['mercado livre', 'aliexpress', 'ponto'];
    
    if (naPlatforms.some(name => p.includes(name))) return `Ver na ${platform}`;
    if (noPlatforms.some(name => p.includes(name))) return `Ver no ${platform}`;
    return `Ver no(a) ${platform}`;
  };

  const platformStyles = product ? getPlatformStyles(product.platform) : null;

  // SEO logic
  const seoData = useMemo(() => {
    if (!product) return null;
    return {
      title: `${product.name} - R$ ${product.price.toLocaleString('pt-BR')} na ${product.platform} | Rede Brasil Ofertas`,
      description: `🤑 PAGUE MAIS BARATO: ${product.name} por apenas R$ ${product.price.toLocaleString('pt-BR')} na ${product.platform}. Confira esta e outras ofertas reais, cupons de desconto e promoções na Rede Brasil Ofertas!`,
      url: `${window.location.origin}/produto/${product.slug}`,
      image: product.image_url,
      schema: {
        "@context": "https://schema.org/",
        "@type": "Product",
        "name": product.name,
        "image": [product.image_url],
        "description": product.description || `Promoção imperdível de ${product.name} na ${product.platform}.`,
        "sku": product.id,
        "brand": {
          "@type": "Brand",
          "name": product.platform
        },
        "offers": {
          "@type": "Offer",
          "url": `${window.location.origin}/produto/${product.slug}`,
          "priceCurrency": "BRL",
          "price": product.price,
          "priceValidUntil": new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().split('T')[0],
          "itemCondition": "https://schema.org/NewCondition",
          "availability": "https://schema.org/InStock",
          "seller": {
            "@type": "Organization",
            "name": product.platform
          }
        }
      }
    };
  }, [product]);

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
    <div className="max-w-7xl mx-auto px-6 py-4 md:py-8 min-h-screen bg-transparent">
      {seoData && (
        <Helmet>
          <title>{seoData.title}</title>
          <meta name="description" content={seoData.description} />
          
          {/* Open Graph / Facebook */}
          <meta property="og:type" content="product" />
          <meta property="og:url" content={seoData.url} />
          <meta property="og:title" content={seoData.title} />
          <meta property="og:description" content={seoData.description} />
          <meta property="og:image" content={seoData.image} />

          {/* Twitter */}
          <meta property="twitter:card" content="summary_large_image" />
          <meta property="twitter:url" content={seoData.url} />
          <meta property="twitter:title" content={seoData.title} />
          <meta property="twitter:description" content={seoData.description} />
          <meta property="twitter:image" content={seoData.image} />

          {/* Canonical */}
          <link rel="canonical" href={seoData.url} />

          {/* Structured Data */}
          <script type="application/ld+json">
            {JSON.stringify(seoData.schema)}
          </script>
        </Helmet>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-start">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100"
        >
          <img
            src={product.image_url}
            alt={product.name}
            className="w-full h-auto rounded-2xl object-contain shadow-2xl shadow-gray-100"
            referrerPolicy="no-referrer"
            // @ts-ignore
            fetchpriority="high"
            decoding="async"
            loading="eager"
          />
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 ${platformStyles?.bg} ${platformStyles?.text} text-[10px] font-black uppercase tracking-[0.2em] rounded-lg shadow-sm`}>
                {product.platform}
              </span>
              <span className="flex items-center gap-1.5 text-amber-600 text-[10px] font-black uppercase tracking-widest">
                <Clock size={14} className="animate-pulse" /> Oferta Limitada
              </span>
            </div>
            
            <h1 className="text-3xl md:text-5xl font-black text-slate-900 leading-[1.1] tracking-tight">
              {product.name}
            </h1>
          </div>

          <div className="flex items-center gap-6 py-6 border-y border-gray-100">
            <div className="flex flex-col">
              <span className="text-[40px] md:text-[56px] font-black text-slate-900 leading-none tracking-tighter">
                <span className="text-lg md:text-2xl align-top mr-1">R$</span>
                {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
            
            {product.old_price > product.price && (
              <div className="flex flex-col gap-1">
                <span className="text-sm md:text-lg text-slate-300 line-through font-bold">
                  R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
                <span className="bg-emerald-500 text-white text-[10px] md:text-xs font-black px-2 py-1 rounded-lg w-fit shadow-lg shadow-emerald-100">
                  ECONOMIZE {Math.round((1 - product.price / product.old_price) * 100)}%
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
            {product.coupon_code && (
              <div className="mb-4 p-4 bg-amber-50 rounded-2xl border border-amber-200 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-600">Cupom Disponível</span>
                  <span className="text-xl font-black text-slate-900 mono">{product.coupon_code}</span>
                </div>
                <button
                  onClick={handleCopyCoupon}
                  className="w-full bg-white text-slate-900 border-2 border-slate-900 py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-900 hover:text-white transition-all group"
                >
                  {copiedCoupon ? (
                    <>
                      <CheckCircle size={18} className="text-emerald-500" /> COPIADO!
                    </>
                  ) : (
                    <>
                      COPIAR CUPOM
                    </>
                  )}
                </button>
              </div>
            )}
            
            <button
              onClick={handleBuyClick}
              className={`relative overflow-hidden w-full ${platformStyles?.bg} ${platformStyles?.text} py-5 px-8 rounded-2xl font-black text-xl flex items-center justify-center gap-3 ${platformStyles?.hover} transition-all shadow-xl ${platformStyles?.shadow} transform hover:scale-[1.02] active:scale-[0.98] group/btn`}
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
      {product.description && (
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
      )}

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
            className="md:hidden fixed bottom-0 left-0 right-0 p-4 bg-white/90 backdrop-blur-md border-t border-gray-100 z-50 text-center"
          >
            <button
              onClick={handleBuyClick}
              className={`w-full ${platformStyles?.bg} ${platformStyles?.text} py-4 px-6 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg ${platformStyles?.shadow} uppercase text-xs tracking-widest`}
            >
              {getPlatformText(product.platform)} <ExternalLink size={20} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
