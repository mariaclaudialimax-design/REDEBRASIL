import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { 
  CheckCircle, ExternalLink, ChevronRight, TrendingUp, Clock, 
  Share2, MessageCircle, MoreHorizontal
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
  const [showShareMenu, setShowShareMenu] = useState(false);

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
    const canonicalUrl = `${window.location.origin}/${product.slug}`;
    const imageUrl = product.image_url.startsWith('http')
      ? product.image_url
      : `${window.location.origin}${product.image_url.startsWith('/') ? '' : '/'}${product.image_url}`;
    return {
      title: `${product.name} por R$ ${priceStr}${discountSuffix} - Rede Brasil Ofertas`,
      description: `✅ ${product.name} com o MELHOR PREÇO: R$ ${priceStr}${discount > 0 ? ` (${discount}% de desconto)` : ''} na ${product.platform}. Oferta por tempo limitado!`,
      image: imageUrl,
      url: canonicalUrl,
      price: product.price,
      discount
    };
  }, [product]);

  const productSchema = useMemo(() => {
    if (!product || !seoData) return null;

    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      image: [seoData.image],
      description: product.description || seoData.description,
      sku: product.id,
      brand: {
        '@type': 'Brand',
        name: product.platform,
      },
      offers: {
        '@type': 'Offer',
        url: seoData.url,
        priceCurrency: 'BRL',
        price: product.price.toFixed(2),
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
      },
    };
  }, [product, seoData]);

  if (loading || !product) return (
    <div className="min-h-screen bg-white flex items-center justify-center font-sans">
      <div className="w-12 h-12 border-4 border-gray-100 border-t-black rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      {seoData && (
        <Helmet>
          <title>{seoData.title}</title>
          <meta name="description" content={seoData.description} />
          <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
          <link rel="canonical" href={seoData.url} />
          <meta property="og:type" content="product" />
          <meta property="og:title" content={seoData.title} />
          <meta property="og:description" content={seoData.description} />
          <meta property="og:image" content={seoData.image} />
          <meta property="og:url" content={seoData.url} />
          <meta property="og:site_name" content="Rede Brasil Ofertas" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={seoData.title} />
          <meta name="twitter:description" content={seoData.description} />
          <meta name="twitter:image" content={seoData.image} />
          {productSchema && (
            <script type="application/ld+json">
              {JSON.stringify(productSchema)}
            </script>
          )}
        </Helmet>
      )}

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-4 md:pt-8 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] items-start gap-10 lg:gap-16">
           {/* Imagem */}
           <div className="w-full lg:sticky lg:top-28">
              <div className="md:hidden mb-4">
                 <h1 className="text-[20px] font-bold text-slate-900 leading-tight capitalize">
                    {(product.name || '').toLowerCase()}
                 </h1>
              </div>

              <div className="md:hidden mb-4">
                 <div className="relative w-full flex items-center justify-center">
                    <div className="w-full max-w-[280px] h-[280px] flex items-center justify-center">
                       <img src={product.image_url} alt={product.name} className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="absolute bottom-3 right-3">
                      <button onClick={() => setShowShareMenu(!showShareMenu)} className="flex items-center gap-1 bg-white/95 backdrop-blur px-3 py-2 rounded-full border border-gray-100 shadow-md">
                       <Share2 size={14} className="text-[#25D366]" />
                       <span className="text-xs font-bold text-slate-700 ml-0.5">Enviar</span>
                      </button>
                      <AnimatePresence>
                        {showShareMenu && (
                        <div className="absolute bottom-full right-0 mb-2 w-48 bg-white rounded-2xl shadow-2xl border border-gray-100 py-2 z-[70]">
                           <div className="fixed inset-0 z-[-1]" onClick={() => setShowShareMenu(false)} />
                           <button onClick={() => {
                             const text = `🔥 *${product.name}* - R$ ${product.price.toLocaleString('pt-BR')} \n${window.location.origin}/r/${product.id.substring(0, 8)}`;
                             window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
                             setShowShareMenu(false);
                           }} className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-gray-700 hover:bg-gray-50 text-left">
                              <div className="text-[#25D366]"><Share2 size={16} /></div> Whatsapp
                           </button>
                           <button onClick={() => {
                             navigator.clipboard.writeText(`${window.location.origin}/r/${product.id.substring(0, 8)}`);
                             setShowShareMenu(false);
                           }} className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-gray-700 hover:bg-gray-50 border-t border-gray-50 text-left">
                              <div className="text-[#2563EB]"><ExternalLink size={16} /></div> Copiar link
                           </button>
                        </div>
                      )}
                    </AnimatePresence>
                    </div>
                 </div>
              </div>

              <div className="hidden md:flex bg-white border border-gray-100 rounded-[40px] p-14 items-center justify-center min-h-[620px] shadow-sm relative group">
                 <img src={product.image_url} alt={product.name} className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-105" />
              </div>
           </div>

           {/* Informações */}
           <div className="w-full min-w-0 space-y-6 md:space-y-8">
              <div className="hidden md:block border-b border-gray-100 pb-6">
                 <h1 className="text-[32px] xl:text-[36px] font-black text-slate-800 leading-tight capitalize">{product.name}</h1>
              </div>

              <div className="space-y-6">
                  <div className="flex flex-col gap-6">
                      <div className="flex flex-col gap-4">
                         <div className="flex items-baseline gap-1.5 text-[#2563EB]">
                            <span className="text-[24px] md:text-[20px] font-black">R$</span>
                            <span className="text-[24px] md:text-[52px] font-black tracking-tighter leading-none">
                               {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                         </div>
                         
                      </div>

                      <div className="relative" ref={mainCtaRef}>
                         <button onClick={handleBuyClick} className="w-full h-15 bg-primary hover:bg-primary-dark text-white rounded-full font-black text-[18px] flex items-center justify-center gap-2 transition-all shadow-xl">
                            <span>Ir para <span className="capitalize">{product.platform}</span></span>
                            <ChevronRight size={22} />
                         </button>
                      </div>

                      <div className="hidden md:flex items-center gap-3 px-4 py-3 bg-emerald-50/60 border border-emerald-100 rounded-2xl">
                        <div className="w-10 h-10 bg-[#25D366] rounded-xl flex items-center justify-center shadow-sm shrink-0">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[11px] font-black text-emerald-600 uppercase leading-none mb-1">Oferta no WhatsApp</span>
                          <span className="block text-xs font-semibold text-slate-700 leading-none">Receba alertas e promoções no grupo</span>
                        </div>
                        <button onClick={() => window.open('https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq', '_blank')} className="ml-auto text-[10px] font-black underline text-slate-400 uppercase shrink-0">Entrar</button>
                      </div>
                      
                      <div className="md:hidden flex items-center gap-3 px-4 py-3 bg-emerald-50/60 border border-emerald-100 rounded-2xl">
                        <div className="w-9 h-9 bg-[#25D366] rounded-xl flex items-center justify-center shadow-sm shrink-0">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[11px] font-black text-emerald-600 uppercase leading-none mb-1">Oferta no WhatsApp</span>
                          <span className="block text-xs font-semibold text-slate-700 leading-none">Receba alertas e promoções no grupo</span>
                        </div>
                        <button onClick={() => window.open('https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq', '_blank')} className="ml-auto text-[10px] font-black underline text-slate-400 uppercase shrink-0">Entrar</button>
                      </div>
                      
                      <div className="flex items-center gap-4">
                          <div className="relative">
                            <button onClick={() => setShowShareMenu(!showShareMenu)} className="flex items-center gap-2 text-slate-400 hover:text-slate-600 transition-colors font-bold text-xs py-2 uppercase tracking-tight">
                               <Share2 size={14} /> Compartilhar Promoção
                            </button>

                            <AnimatePresence>
                              {showShareMenu && (
                                <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-2xl shadow-2xl border border-gray-100 py-2 z-[70]">
                                   <div className="fixed inset-0 z-[-1]" onClick={() => setShowShareMenu(false)} />
                                   <button onClick={() => {
                                     const text = `🔥 *${product.name}* - R$ ${product.price.toLocaleString('pt-BR')} \n${window.location.origin}/r/${product.id.substring(0, 8)}`;
                                     window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
                                     setShowShareMenu(false);
                                   }} className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-gray-700 hover:bg-gray-50 text-left">
                                      <div className="text-[#25D366]"><Share2 size={16} /></div> Whatsapp
                                   </button>
                                   <button onClick={() => {
                                     navigator.clipboard.writeText(`${window.location.origin}/r/${product.id.substring(0, 8)}`);
                                     setShowShareMenu(false);
                                   }} className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-gray-700 hover:bg-gray-50 border-t border-gray-50 text-left">
                                      <div className="text-[#2563EB]"><ExternalLink size={16} /></div> Copiar link
                                   </button>
                                </div>
                              )}
                            </AnimatePresence>
                          </div>

                           {product.coupon_code && (
                              <div className="flex-1 flex items-center justify-between px-4 h-12 bg-orange-50/30 border border-dashed border-orange-200 rounded-xl cursor-pointer min-w-0" onClick={handleCopyCoupon}>
                                 <span className="text-[10px] font-black text-orange-400 truncate uppercase">{product.coupon_code}</span>
                                 <button className="text-[10px] font-black text-orange-600 uppercase ml-2">{copiedCoupon ? 'Copiado' : 'Copiar'}</button>
                              </div>
                           )}
                      </div>
                  </div>

                  {product.bullet_points && product.bullet_points.length > 0 && (
                     <div className="pt-6 border-t border-gray-100">
                        <h3 className="text-sm font-black text-slate-800 uppercase mb-4">Destaques</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                           {product.bullet_points.map((point, i) => (
                              <div key={i} className="flex items-start gap-2.5 text-slate-500">
                                 <CheckCircle size={16} className="text-[#25D366] mt-0.5" />
                                 <span className="text-xs font-semibold">{point}</span>
                              </div>
                           ))}
                        </div>
                     </div>
                  )}
              </div>
           </div>
        </div>

        {relatedProducts.length > 0 && (
          <div className="pt-20 border-t border-gray-100 mt-20">
            <h2 className="text-3xl font-black text-slate-800 mb-10">Quem viu este produto, se interessou por:</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {relatedProducts.slice(0, 6).map(related => (
                <ProductListCard key={related.id} product={related} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
