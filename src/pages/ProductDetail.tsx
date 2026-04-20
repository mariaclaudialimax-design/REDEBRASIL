import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';

import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, ChevronRight, Share2, Copy } from 'lucide-react';
import { ProductListCard } from '@/src/components/ProductListCard';
import { resolveImageUrl } from '@/src/lib/imageUrl';
import { getCanonicalCategory, getCategorySlug, getDisplayCategory } from '@/src/lib/categories';
import { getRelatedCategoryLinks } from '@/src/lib/organicSeo';

function titleCaseStore(value: string | null | undefined) {
  const normalized = String(value || '').trim().toLowerCase();
  const known: Record<string, string> = {
    shopee: 'Shopee',
    amazon: 'Amazon',
    'mercado livre': 'Mercado Livre',
    mercadolivre: 'Mercado Livre',
    aliexpress: 'AliExpress',
    magalu: 'Magalu',
    samsung: 'Samsung',
  };
  return known[normalized] || String(value || '').trim();
}

function cleanProductDescription(value: string | null | undefined) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text;
}

function trimDescription(value: string, maxLength = 158) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const trimmed = text.slice(0, maxLength - 1);
  const safe = trimmed.slice(0, Math.max(0, trimmed.lastIndexOf(' '))).trim();
  return `${safe || trimmed}...`;
}

export function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCoupon, setCopiedCoupon] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);

  const highlightItems = useMemo(() => {
    if (!product) return [];
    const generated: string[] = [];
    if (product.old_price > product.price) {
      const off = Math.round((1 - product.price / product.old_price) * 100);
      if (off > 0) generated.push(`Economia de ${off}% em relação ao preço anterior`);
    }
    if (product.coupon_code) generated.push(`Cupom disponível: ${product.coupon_code}`);
    if (product.platform) generated.push(`Loja parceira: ${String(product.platform).toUpperCase()}`);
    return generated.slice(0, 4);
  }, [product]);

  useEffect(() => {
    async function fetchProduct() {
      if (!slug) return;
      const pid = new URLSearchParams(location.search).get('pid')?.trim() || '';
      try {
        let res = await fetch(`/api/products?slug=${slug}&single=true`);
        let json = await res.json();
        let data = json?.data || json;
        
        if (!res.ok || !data || !data.id) {
           res = await fetch(`/api/products?id=${slug}&single=true`);
           json = await res.json();
           data = json?.data || json;
        }

        if ((!res.ok || !data || !data.id) && pid) {
           res = await fetch(`/api/products?id=${encodeURIComponent(pid)}&single=true`);
           json = await res.json();
           data = json?.data || json;
        }
        
        if (!res.ok || !data || !data.id) {
          navigate('/', { replace: true });
          return;
        }

        setProduct(data);
        setLoading(false);

        const relRes = await fetch(`/api/products?category=${encodeURIComponent(data.category)}&neq_id=${data.id}&limit=6`);
        const relJson = await relRes.json();
        if (relRes.ok && relJson.data) setRelatedProducts(relJson.data);

        trackEvent('view_product', { product_id: data.id, value: data.price });
      } catch (e) {
        navigate('/', { replace: true });
      }
    }
    fetchProduct();
  }, [slug, location.search, navigate]);

  const seoData = useMemo(() => {
    if (!product) return null;
    const priceStr = product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const storeName = titleCaseStore(product.platform);
    return {
      title: String(product.seo_title || '').trim() || `${product.name} por R$ ${priceStr} | ${storeName || 'Rede Brasil'}`,
      description:
        String(product.seo_description || '').trim() ||
        trimDescription(cleanProductDescription(product.description)) ||
        product.name,
      image: resolveImageUrl(product.image_url),
      url: `${window.location.origin}/${product.slug || product.id}`,
    };
  }, [product]);

  const relatedCategoryLinks = useMemo(() => {
    if (!product?.category) return [];
    const canonical = getCanonicalCategory(product.category) || product.category;
    return getRelatedCategoryLinks(canonical, 3);
  }, [product?.category]);

  const displayCategory = useMemo(() => {
    if (!product?.category) return null;
    return getDisplayCategory(product.category);
  }, [product?.category]);

  const breadcrumbSchema = useMemo(() => {
    if (!product) return null;
    const items: Array<{ '@type': 'ListItem'; position: number; name: string; item: string }> = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${window.location.origin}/`,
      },
    ];

    if (displayCategory) {
      items.push({
        '@type': 'ListItem',
        position: 2,
        name: displayCategory,
        item: `${window.location.origin}/categoria/${getCategorySlug(displayCategory)}`,
      });
    }

    items.push({
      '@type': 'ListItem',
      position: displayCategory ? 3 : 2,
      name: product.name,
      item: `${window.location.origin}/${product.slug || product.id}`,
    });

    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items,
    };
  }, [displayCategory, product]);

  const productSchema = useMemo(() => {
    if (!product) return null;
    const storeName = titleCaseStore(product.platform);
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      image: resolveImageUrl(product.image_url),
      description: trimDescription(cleanProductDescription(product.description), 200),
      sku: product.id,
      brand: {
        '@type': 'Brand',
        name: storeName || 'Rede Brasil',
      },
      offers: {
        '@type': 'Offer',
        url: `${window.location.origin}/${product.slug || product.id}`,
        priceCurrency: 'BRL',
        price: product.price,
        itemCondition: 'https://schema.org/NewCondition',
        availability: 'https://schema.org/InStock',
        seller: {
          '@type': 'Organization',
          name: storeName || 'Rede Brasil',
        },
      },
    };
  }, [product]);

  if (loading || !product) {
    return (
      <div className="min-h-screen bg-[#f5f5f5] flex items-center justify-center">
        <div className="h-10 w-10 rounded-full border-4 border-[#ece8df] border-t-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      {seoData && (
        <Helmet>
          <title>{seoData.title}</title>
          <meta name="description" content={seoData.description} />
          <link rel="canonical" href={seoData.url} />
          <meta property="og:title" content={seoData.title} />
          <meta property="og:description" content={seoData.description} />
          <meta property="og:url" content={seoData.url} />
          <meta property="og:type" content="product" />
          <meta property="og:image" content={seoData.image} />
          <meta name="twitter:title" content={seoData.title} />
          <meta name="twitter:description" content={seoData.description} />
          <meta name="twitter:image" content={seoData.image} />
          {breadcrumbSchema ? <script type="application/ld+json">{JSON.stringify(breadcrumbSchema)}</script> : null}
          {productSchema ? <script type="application/ld+json">{JSON.stringify(productSchema)}</script> : null}
        </Helmet>
      )}

      <div className="mx-auto max-w-[1440px] px-0 md:px-8 pt-4 pb-0 md:py-6 transition-all duration-500">
        <nav className="mb-4 px-4 md:px-0 text-[10px] md:text-xs font-semibold text-slate-500 flex items-center justify-center md:justify-start gap-2 overflow-hidden whitespace-nowrap uppercase tracking-wider">
          <Link to="/" className="hover:text-slate-900 shrink-0">Home</Link>
          {displayCategory ? (
            <>
              <ChevronRight size={12} className="shrink-0" />
              <Link
                to={`/categoria/${getCategorySlug(displayCategory)}`}
                className="hover:text-slate-900 shrink-0 max-w-[38vw] truncate"
              >
                {displayCategory}
              </Link>
            </>
          ) : null}
          <ChevronRight size={12} className="shrink-0" />
          <span className="text-slate-800 truncate min-w-0">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-4 md:gap-8 px-4 md:px-0">
          <div className="ui-card p-4 sm:p-8 flex items-center justify-center bg-white rounded-[24px] md:rounded-[32px] overflow-hidden shadow-xl border-none">
             <img 
               src={resolveImageUrl(product.image_url)} 
               alt={product.name} 
               className="h-[280px] sm:h-[500px] w-full object-contain hover:scale-110 transition-transform duration-500" 
               onError={(e) => {
                 const target = e.target as HTMLImageElement;
                 const fallback = 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';
                 if (target.src !== fallback) {
                   target.src = fallback;
                 }
               }}
             />
          </div>

          <div className="space-y-4">
            <div className="ui-card p-6 md:p-10 bg-white rounded-[24px] md:rounded-[32px] shadow-xl border-none">
              <div className="flex items-center gap-2 mb-6">
                 <div className="px-3 py-1 bg-emerald-50 text-emerald-600 text-[10px] font-bold uppercase rounded-full">Preço Verificado</div>
                 <div className="text-[10px] font-semibold text-slate-300 uppercase tracking-widest">{product.platform}</div>
              </div>
              
              <h1 className="text-xl md:text-[2.15rem] font-bold text-slate-900 leading-[1.2] mb-6">
                {product.name}
              </h1>

              <div className="flex flex-col mb-8">
                 {product.old_price > product.price && (
                    <span className="text-sm text-slate-400 line-through font-medium mb-1">R$ {product.old_price.toLocaleString('pt-BR')}</span>
                 )}
                 <div className="flex items-baseline gap-1 text-blue-600">
                    <span className="text-base md:text-lg font-bold">R$</span>
                    <span className="text-4xl md:text-[3.85rem] font-bold tracking-tighter leading-none">
                      {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                 </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
                  <Link 
                    to={`/r/${product.id}`}
                    className="flex-grow h-14 bg-[#00bf63] text-white rounded-2xl flex items-center justify-center gap-2 font-bold text-base md:text-[1.05rem] shadow-lg shadow-emerald-100 hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    Ir para loja <ChevronRight size={20} />
                  </Link>
                  
                  <div className="relative">
                      <button 
                        onClick={() => setShowShareMenu(!showShareMenu)}
                        className="w-full h-14 bg-white text-slate-600 rounded-2xl flex items-center justify-center gap-2 font-bold hover:bg-slate-50 transition-all shadow-sm"
                      >
                        <Share2 size={18} /> Compartilhar
                      </button>
                      <AnimatePresence>
                        {showShareMenu && (
                            <motion.div 
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="absolute bottom-full left-0 right-0 mb-2 p-2 bg-white rounded-2xl shadow-2xl z-50"
                            >
                                <button 
                                    onClick={() => {
                                        const shortId = String(product.id).slice(0, 10);
                                        const text = `${product.name}\nR$ ${product.price}\n${window.location.origin}/r/${shortId}`;
                                        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`);
                                    }}
                                    className="w-full p-3 text-left hover:bg-emerald-50 text-emerald-600 font-bold rounded-xl flex items-center gap-2"
                                >
                                    WhatsApp
                                </button>
                                <button 
                                    onClick={() => {
                                        const shortId = String(product.id).slice(0, 10);
                                        navigator.clipboard.writeText(`${window.location.origin}/r/${shortId}`);
                                        setShowShareMenu(false);
                                    }}
                                    className="w-full p-3 text-left hover:bg-blue-50 text-blue-600 font-bold rounded-xl flex items-center gap-2"
                                >
                                    Copiar link
                                </button>
                            </motion.div>
                        )}
                      </AnimatePresence>
                  </div>
              </div>

              {product.coupon_code && (
                  <div className="p-5 bg-slate-50 rounded-2xl border border-dashed border-slate-200 flex items-center justify-between">
                      <div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">Cupom</div>
                          <div className="text-xl font-bold text-slate-900">{product.coupon_code}</div>
                      </div>
                      <button 
                        onClick={() => {
                            navigator.clipboard.writeText(product.coupon_code || '');
                            setCopiedCoupon(true);
                            setTimeout(() => setCopiedCoupon(false), 2000);
                        }}
                        className={`h-11 px-5 rounded-xl font-semibold flex items-center gap-2 transition-all ${
                            copiedCoupon ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
                        }`}
                      >
                          {copiedCoupon ? 'Copiado' : 'Copiar'} <Copy size={14} />
                      </button>
                  </div>
              )}
            </div>

            {highlightItems.length > 0 && (
              <div className="ui-card p-6 bg-white rounded-none md:rounded-[32px] shadow-lg">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4">Destaques desta oferta</h3>
                <div className="space-y-3">
                  {highlightItems.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm font-bold text-slate-700">
                       <CheckCircle size={18} className="text-emerald-500 shrink-0" />
                       {item}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {displayCategory ? (
              <div className="ui-card p-6 bg-white rounded-none md:rounded-[32px] shadow-lg">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Continue explorando</h3>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/categoria/${getCategorySlug(displayCategory)}`}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Ver mais em {displayCategory}
                  </Link>
                  {relatedCategoryLinks.map((item) => (
                    <Link
                      key={item.href}
                      to={item.href}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {relatedProducts.length > 0 && (
          <section className="mt-12 mb-16 px-0 md:px-0">
            <h2 className="text-2xl font-black text-slate-900 mb-6 px-5 md:px-0">Também pode te interessar</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-y-3 md:gap-6">
              {relatedProducts.slice(0, 6).map((rel) => (
                <ProductListCard key={rel.id} product={rel} hideShare={true} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

