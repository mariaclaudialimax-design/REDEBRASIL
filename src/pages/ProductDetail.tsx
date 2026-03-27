import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { 
  CheckCircle, ExternalLink, ChevronRight, TrendingUp, Clock, 
  Share2, MessageCircle, MoreHorizontal, Thermometer
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ProductListCard } from '@/src/components/ProductListCard';

export function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const mainCtaRef = useRef<HTMLDivElement>(null);
  const [isMainCtaVisible, setIsMainCtaVisible] = useState(true);
  const [copiedCoupon, setCopiedCoupon] = useState(false);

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

      setProduct(data as Product);
      setLoading(false);
      
      const { data: related } = await supabase
        .from('products')
        .select('*')
        .neq('id', data.id)
        .order('created_at', { ascending: false })
        .limit(6);
      
      if (related) setRelatedProducts(related);
      
      trackEvent({ product: data, event_type: 'view' });
    }

    fetchProduct();
  }, [slug, navigate]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setIsMainCtaVisible(entry.isIntersecting),
      { threshold: 0.1 }
    );

    if (mainCtaRef.current) observer.observe(mainCtaRef.current);
    return () => observer.disconnect();
  }, [loading]);

  const handleBuyClick = async () => {
    if (!product) return;
    trackEvent({ product: product, event_type: 'click' });
    window.location.href = `/api/redirect?id=${product.id}`;
  };

  const handleCopyCoupon = () => {
    if (!product?.coupon_code) return;
    navigator.clipboard.writeText(product.coupon_code);
    setCopiedCoupon(true);
    setTimeout(() => setCopiedCoupon(false), 2000);
  };

  const seoData = useMemo(() => {
    if (!product) return null;
    const discount = product.old_price > product.price
      ? Math.round((1 - product.price / product.old_price) * 100)
      : 0;
    const discountSuffix = discount > 0 ? ` | ${discount}% OFF` : '';
    const priceStr = product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    return {
      title: `${product.name} por R$ ${priceStr}${discountSuffix} - Rede Brasil Ofertas`,
      description: `✅ ${product.name} com o MELHOR PREÇO: R$ ${priceStr}${discount > 0 ? ` (${discount}% de desconto)` : ''} na ${product.platform}. Oferta por tempo limitado!`,
      image: product.image_url,
      url: window.location.href,
      price: product.price,
      discount
    };
  }, [product]);

  if (loading || !product) return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="w-12 h-12 border-4 border-gray-100 border-t-black rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-['Outfit']">
      {seoData && (
        <Helmet>
          {/* SEO Standard */}
          <title>{seoData.title}</title>
          <meta name="description" content={seoData.description} />
          <link rel="canonical" href={seoData.url} />

          {/* Open Graph / Facebook / WhatsApp */}
          <meta property="og:type" content="product" />
          <meta property="og:title" content={seoData.title} />
          <meta property="og:description" content={seoData.description} />
          <meta property="og:image" content={seoData.image} />
          <meta property="og:url" content={seoData.url} />
          <meta property="og:site_name" content="Rede Brasil Ofertas" />

          {/* Twitter */}
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={seoData.title} />
          <meta name="twitter:description" content={seoData.description} />
          <meta name="twitter:image" content={seoData.image} />

          {/* JSON-LD Structured Data (Google Rich Snippets) */}
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org/",
              "@type": "Product",
              "name": product.name,
              "image": [product.image_url],
              "description": seoData.description,
              "sku": product.id,
              "brand": {
                "@type": "Brand",
                "name": product.platform
              },
              "aggregateRating": {
                "@type": "AggregateRating",
                "ratingValue": "4.7",
                "reviewCount": "89"
              },
              "offers": {
                "@type": "Offer",
                "url": seoData.url,
                "priceCurrency": "BRL",
                "price": product.price,
                "priceValidUntil": new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                "itemCondition": "https://schema.org/NewCondition",
                "availability": "https://schema.org/InStock",
                "seller": {
                  "@type": "Organization",
                  "name": "Rede Brasil Ofertas"
                },
                "hasMerchantReturnPolicy": {
                  "@type": "MerchantReturnPolicy",
                  "applicableCountry": "BR",
                  "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
                  "merchantReturnDays": 7
                }
              }
            })}
          </script>
        </Helmet>
      )}

      <div className="max-w-6xl mx-auto w-full px-4 md:px-6 py-4 md:py-6 space-y-4">
        
        {/* 🧭 Main Card (Compact) */}
        <div className="bg-white rounded-[32px] shadow-sm border border-gray-100 overflow-hidden">
           
           {/* Top Info (Compact) */}
           <div className="p-5 md:p-8 border-b border-gray-50">
              <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between gap-4">
                    <h1 className="text-xl md:text-2xl font-bold text-slate-800 leading-tight">
                       {product.name}
                    </h1>
                    <button className="p-1.5 text-gray-300 hover:text-gray-500 rounded-full border border-gray-100 shrink-0">
                       <MoreHorizontal size={20} />
                    </button>
                 </div>

                 <div className="flex items-center justify-between border-t border-gray-50 pt-3">
                     <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 bg-[#FFC107]/10 px-3 py-1 rounded-full border border-[#FFC107]/20">
                           <TrendingUp size={14} className="text-[#FFC107]" />
                           <span className="text-[11px] font-black text-[#FFC107]">845° 🔥</span>
                        </div>
                     </div>
                     <button 
                        onClick={() => {
                           const shareUrl = `${window.location.origin}/r/${product.id.substring(0, 8)}`;
                           if (navigator.share) {
                              navigator.share({
                                 title: product.name,
                                 text: `🔥 *OFERTA IMPERDÍVEL!* \n\n*${product.name}*\n\n💰 Por apenas *R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n\n✅ Confira aqui:`,
                                 url: shareUrl,
                              });
                           } else {
                              navigator.clipboard.writeText(`🔥 *OFERTA IMPERDÍVEL!* \n\n*${product.name}*\n\n💰 Por apenas *R$ ${product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}*\n\n✅ Confira aqui: \n${shareUrl}`);
                              alert('Texto e link copiados com sucesso!');
                           }
                        }}
                        className="flex items-center gap-1.5 bg-gray-50 px-4 py-1.5 rounded-full border border-gray-200 hover:bg-white transition-all shadow-sm group"
                     >
                        <Share2 size={14} className="text-gray-400 group-hover:text-[#FFC107]" />
                        <span className="text-[11px] font-black text-slate-700">Compartilhar</span>
                     </button>
                 </div>
              </div>
           </div>

           {/* Content Area (Compact) */}
           <div className="p-5 md:p-8 flex flex-col md:flex-row gap-8 items-center">
              <div className="w-full md:w-[40%] flex items-center justify-center relative bg-white">
                 <img 
                   src={product.image_url} 
                   alt={product.name} 
                   className="w-full max-w-[240px] h-auto object-contain mix-blend-multiply"
                 />
                 {product.old_price > product.price && (
                    <div className="absolute top-0 right-0 bg-emerald-500 text-white px-2 py-0.5 rounded-lg font-black text-xs shadow-lg shadow-emerald-500/20">
                       -{Math.round((1 - product.price / product.old_price) * 100)}% OFF
                    </div>
                 )}
              </div>

              <div className="w-full md:w-[60%] flex flex-col gap-6 border-l md:border-l border-gray-50 md:pl-8">
                 <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 mb-1">
                       <div className="text-[9px] font-black uppercase tracking-[0.2em] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-md">{product.platform}</div>
                       <span className="text-[10px] text-gray-300 font-bold">• há 32m</span>
                    </div>
                    {product.old_price > product.price && (
                       <span className="text-sm font-bold text-gray-300 line-through">R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    )}
                     <div className="flex items-baseline gap-1">
                        <span className="text-lg font-black text-[#10B981]">R$</span>
                        <span className="text-5xl font-black text-[#10B981] tracking-tighter">
                           {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                     </div>
                 </div>

                 <div className="space-y-3" ref={mainCtaRef}>
                     <button 
                        onClick={handleBuyClick}
                        className="w-full h-14 bg-[#1A1A1A] hover:bg-[#FFC107] text-white hover:text-black rounded-2xl font-black text-base flex items-center justify-center gap-2 transform active:scale-[0.98] transition-all shadow-xl shadow-black/10"
                     >
                        Comprar Agora <ChevronRight size={20} />
                     </button>
                    
                    {product.coupon_code && (
                       <div className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-xl">
                          <span className="text-[10px] font-black text-gray-400">{product.coupon_code}</span>
                           <button onClick={handleCopyCoupon} className="text-[10px] font-black text-[#FFC107]">{copiedCoupon ? 'COPIADO' : 'COPIAR'}</button>
                       </div>
                    )}
                 </div>
              </div>
           </div>
        </div>

        {/* RELATED PRODUCTS (Global & Elegant) */}
        {relatedProducts.length > 0 && (
          <div className="pt-8 mb-20">
            <div className="flex items-end justify-between mb-6 pb-4 border-b border-gray-100">
               <div className="space-y-1">
                  <h2 className="text-2xl font-black text-slate-800 tracking-tight">Aproveite também</h2>
                  <p className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">Ofertas selecionadas para você</p>
               </div>
               <Link to="/" className="text-xs font-black text-[#FF6B00] hover:text-black transition-colors uppercase tracking-widest pb-1">Ver tudo</Link>
            </div>
            <div className="grid grid-cols-1 gap-4">
              {relatedProducts.map(related => (
                <ProductListCard key={related.id} product={related} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
