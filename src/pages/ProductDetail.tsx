import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';

import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, ChevronRight, Share2, Copy, ExternalLink, ArrowLeft } from 'lucide-react';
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
      if (off > 0) generated.push(`Economia de ${off}% confirmada`);
    }
    if (product.coupon_code) generated.push(`Cupom de desconto: ${product.coupon_code}`);
    if (product.platform) generated.push(`Vendido por: ${titleCaseStore(product.platform)}`);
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
      title: String(product.seo_title || '').trim() || `${product.name} - R$ ${priceStr} | ${storeName}`,
      description:
        String(product.seo_description || '').trim() ||
        trimDescription(cleanProductDescription(product.description)) ||
        product.name,
      image: resolveImageUrl(product.image_url),
      url: `${window.location.origin}/${product.slug || product.id}`,
    };
  }, [product]);

  if (loading || !product) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="h-10 w-10 rounded-full border-4 border-slate-200 border-t-slate-900 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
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
        </Helmet>
      )}

      <div className="mx-auto max-w-[1280px] px-4 md:px-8 py-8 md:py-12">
        {/* Navigation / Breadcrumb */}
        <div className="mb-8 flex items-center gap-4 text-xs font-medium text-slate-400">
          <Link to="/" className="flex items-center gap-1 hover:text-slate-900 transition-colors">
            <ArrowLeft size={14} /> Voltar para Home
          </Link>
          <span className="w-px h-3 bg-slate-200" />
          <div className="flex items-center gap-2 uppercase tracking-widest">
            <span className="truncate max-w-[200px]">{getDisplayCategory(product.category) || 'Ofertas'}</span>
            <ChevronRight size={10} />
            <span className="text-slate-900 font-bold truncate max-w-[300px]">{product.name}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">
          {/* Left: Image Container */}
          <div className="relative">
            <div className="aspect-square bg-white rounded-xl border border-slate-100 p-8 md:p-16 flex items-center justify-center overflow-hidden">
               <img 
                 src={resolveImageUrl(product.image_url)} 
                 alt={product.name} 
                 className="h-full w-full object-contain" 
                 onError={(e) => {
                   const target = e.target as HTMLImageElement;
                   const fallback = 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=500&auto=format&fit=crop';
                   if (target.src !== fallback) {
                     target.src = fallback;
                   }
                 }}
               />
            </div>
            
            {/* Share / Tools beneath image for desktop */}
            <div className="hidden lg:flex items-center gap-4 mt-8">
               <button 
                  onClick={() => setShowShareMenu(!showShareMenu)}
                  className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors"
               >
                 <Share2 size={16} /> Compartilhar Oferta
               </button>
               <button className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors">
                 <Copy size={16} /> Copiar Link
               </button>
            </div>
          </div>

          {/* Right: Product Info */}
          <div className="flex flex-col">
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{titleCaseStore(product.platform)}</span>
                  {product.old_price > product.price && (
                    <span className="px-2 py-0.5 bg-rose-50 text-rose-600 text-[10px] font-bold rounded border border-rose-100">PREÇO BAIXOU</span>
                  )}
                </div>
                <h1 className="text-2xl md:text-4xl font-bold text-slate-900 leading-tight">
                  {product.name}
                </h1>
              </div>

              <div className="py-6 border-y border-slate-100">
                 {product.old_price > product.price && (
                    <div className="text-sm text-slate-400 line-through mb-1">
                      De R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                 )}
                 <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-slate-500">Por R$</span>
                    <span className="text-5xl md:text-6xl font-black text-slate-900 tracking-tighter">
                      {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                 </div>
                 <div className="mt-2 text-xs font-medium text-emerald-600 flex items-center gap-1">
                   <CheckCircle size={14} /> Oferta verificada há poucos minutos
                 </div>
              </div>

              {product.coupon_code && (
                <div className="p-5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CÓDIGO DO CUPOM</span>
                    <div className="text-xl font-black text-slate-900 uppercase tracking-tight">{product.coupon_code}</div>
                  </div>
                  <button 
                    onClick={() => {
                        navigator.clipboard.writeText(product.coupon_code || '');
                        setCopiedCoupon(true);
                        setTimeout(() => setCopiedCoupon(false), 2000);
                    }}
                    className={`h-11 px-6 rounded-md font-bold text-xs uppercase transition-all ${
                        copiedCoupon ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {copiedCoupon ? 'Copiado!' : 'Copiar Código'}
                  </button>
                </div>
              )}

              <div className="space-y-4 pt-4">
                <Link 
                  to={`/r/${product.id}`}
                  onClick={() => trackEvent('begin_checkout', { product_id: product.id, value: product.price, element: 'detail_cta' })}
                  className="w-full h-16 bg-slate-900 text-white rounded-lg flex items-center justify-center gap-3 font-bold text-lg hover:bg-slate-800 transition-all shadow-xl shadow-slate-900/10"
                >
                  Ir para a loja agora <ExternalLink size={20} />
                </Link>
                
                <p className="text-[10px] text-center text-slate-400 font-medium">
                  Você será redirecionado para o site oficial da {titleCaseStore(product.platform)} para concluir sua compra.
                </p>
              </div>

              {highlightItems.length > 0 && (
                <div className="pt-8 space-y-4">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-widest border-b border-slate-100 pb-2">Informações Adicionais</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {highlightItems.map((item, i) => (
                      <div key={i} className="flex items-start gap-3 text-xs font-medium text-slate-600">
                         <div className="mt-0.5 w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                         {item}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Section: Related */}
        {relatedProducts.length > 0 && (
          <section className="mt-24">
            <div className="flex items-center justify-between mb-8 border-b border-slate-100 pb-4">
               <h2 className="text-xl font-bold text-slate-900">Ofertas Semelhantes</h2>
               <Link to={`/categoria/${getCategorySlug(product.category)}`} className="text-xs font-bold text-slate-500 hover:text-slate-900">
                 Ver tudo de {getDisplayCategory(product.category)}
               </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {relatedProducts.slice(0, 6).map((rel) => (
                <ProductListCard key={rel.id} product={rel} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
