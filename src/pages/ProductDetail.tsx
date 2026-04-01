import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { trackEvent } from '@/src/lib/tracking';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, ChevronRight, Share2 } from 'lucide-react';
import { ProductListCard } from '@/src/components/ProductListCard';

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
  const blocked = new Set([
    'Oferta importada automaticamente pelo Robô Rede Brasil.',
    'Oferta publicada na Rede Brasil Ofertas.',
  ]);
  return blocked.has(text) ? '' : text;
}

function trimDescription(value: string, maxLength = 158) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const trimmed = text.slice(0, maxLength - 1);
  const safe = trimmed.slice(0, Math.max(0, trimmed.lastIndexOf(' '))).trim();
  return `${safe || trimmed}…`;
}

export function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCoupon, setCopiedCoupon] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);

  const highlightItems = useMemo(() => {
    if (!product) return [];

    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    const genericLegacy = new Set([
      'melhor preco do ano',
      'oferta por tempo limitado',
      'entrega rapida',
    ]);

    const cleanedFromDb = (product.bullet_points || [])
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .filter((item) => !genericLegacy.has(normalize(item)));

    const generated: string[] = [];

    if (product.old_price > product.price) {
      const off = Math.round((1 - product.price / product.old_price) * 100);
      if (off > 0) generated.push(`Economia de ${off}% em relação ao preço anterior`);
    }

    if (product.coupon_code) {
      generated.push(`Cupom disponível: ${product.coupon_code}`);
    }

    if (product.platform) {
      generated.push(`Loja parceira: ${String(product.platform).toUpperCase()}`);
    }

    if (product.category) {
      generated.push(`Categoria: ${product.category}`);
    }

    const seen = new Set<string>();
    const merged = [...cleanedFromDb, ...generated].filter((item) => {
      const key = normalize(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return merged.slice(0, 4);
  }, [product]);

  useEffect(() => {
    async function fetchProduct() {
      if (!slug) return;

      const { data, error } = await supabase.from('products').select('*').eq('slug', slug).single();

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

  const seoData = useMemo(() => {
    if (!product) return null;

    const discount = product.old_price > product.price ? Math.round((1 - product.price / product.old_price) * 100) : 0;
    const discountSuffix = discount > 0 ? ` | ${discount}% OFF` : '';
    const priceStr = product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const canonicalUrl = `${window.location.origin}/${product.slug || product.id}`;
    const imageUrl = product.image_url?.startsWith('http')
      ? product.image_url
      : `${window.location.origin}${product.image_url?.startsWith('/') ? '' : '/'}${product.image_url}`;
    const storeName = titleCaseStore(product.platform);
    const cleanDbDescription = cleanProductDescription(product.description);
    const generatedDescription = trimDescription(
      [
        `${product.name} por R$ ${priceStr}.`,
        discount > 0 ? `Aproveite ${discount}% OFF.` : '',
        storeName ? `Oferta na ${storeName}.` : '',
        product.category ? `${product.category} em destaque.` : '',
        product.coupon_code ? `Cupom: ${product.coupon_code}.` : '',
        'Compare e aproveite enquanto estiver disponível.',
      ]
        .filter(Boolean)
        .join(' ')
        .trim(),
    );

    return {
      title: `${product.name} por R$ ${priceStr}${discountSuffix} | ${storeName || 'Rede Brasil Ofertas'}`,
      description: cleanDbDescription ? trimDescription(cleanDbDescription) : generatedDescription,
      image: imageUrl,
      url: canonicalUrl,
      storeName,
    };
  }, [product]);

  const productSchema = useMemo(() => {
    if (!product || !seoData) return null;

    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      image: [seoData.image],
      description: seoData.description,
      sku: product.id,
      brand: seoData.storeName ? { '@type': 'Brand', name: seoData.storeName } : undefined,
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

  function handleBuyClick() {
    if (!product) return;
    trackEvent({ product, event_type: 'click' });
    window.location.href = `/api/redirect?id=${product.id}`;
  }

  function handleCopyCoupon() {
    if (!product?.coupon_code) return;
    navigator.clipboard.writeText(product.coupon_code);
    setCopiedCoupon(true);
    setTimeout(() => setCopiedCoupon(false), 1800);
  }

  if (loading || !product) {
    return (
      <div className="min-h-screen bg-[#f9f9f9] flex items-center justify-center">
        <div className="h-10 w-10 rounded-full border-4 border-[#ece8df] border-t-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f9f9f9]">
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
          {productSchema && <script type="application/ld+json">{JSON.stringify(productSchema)}</script>}
        </Helmet>
      )}

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-3 md:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1.02fr_0.98fr] gap-4 lg:gap-6">
          <div className="ui-card p-4 md:p-5 lg:sticky lg:top-24 h-fit">
            <div className="rounded-md border border-[#ece8df] bg-[#fdfbf6] min-h-[260px] md:min-h-[520px] flex items-center justify-center p-4">
              <img src={product.image_url} alt={product.name} className="max-h-[520px] w-full object-contain" />
            </div>
          </div>

          <div className="space-y-4">
            <div className="ui-card p-4 md:p-5">
              <h1 className="text-2xl md:text-[32px] leading-tight font-semibold tracking-tight text-slate-900">
                {product.name}
              </h1>

              <div className="mt-4 flex items-end gap-2 text-blue-700">
                <span className="text-sm md:text-base font-semibold">R$</span>
                <span className="text-[32px] md:text-[50px] leading-none font-semibold tracking-tight">
                  {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="mt-2 text-sm text-slate-500">
                Vendido por <span className="font-semibold text-slate-800 capitalize">{product.platform}</span>
              </div>

              <div className="mt-4">
                <button
                  onClick={handleBuyClick}
                  className="ui-btn-primary w-full flex-nowrap px-5 py-3 text-base"
                >
                  <span className="leading-none">Comprar agora</span>
                  <ChevronRight size={20} className="block shrink-0" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="relative">
                  <button
                    onClick={() => setShowShareMenu((prev) => !prev)}
                    className="ui-btn-secondary px-3 py-2 text-xs hover:bg-[#f8f6f1]"
                  >
                    <Share2 size={14} />
                    Compartilhar
                  </button>
                  <AnimatePresence>
                    {showShareMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.98 }}
                        className="absolute z-[70] mt-2 w-44 rounded-md border border-[#ece8df] bg-white p-1 shadow-sm"
                      >
                        <div className="fixed inset-0 z-[-1]" onClick={() => setShowShareMenu(false)} />
                        <button
                          onClick={() => {
                            const text = `${product.name} - R$ ${product.price.toLocaleString('pt-BR')}\n${window.location.origin}/r/s${product.id.slice(0, 10)}`;
                            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
                            setShowShareMenu(false);
                          }}
                          className="w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-[#f8f6f1]"
                        >
                          WhatsApp
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${window.location.origin}/r/s${product.id.slice(0, 10)}`);
                            setShowShareMenu(false);
                          }}
                          className="w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-[#f8f6f1]"
                        >
                          Copiar link
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {product.coupon_code && (
                  <button
                    onClick={handleCopyCoupon}
                    className="ui-card-muted px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-[#eef9f1]"
                  >
                    {copiedCoupon ? 'Cupom copiado' : `Cupom: ${product.coupon_code}`}
                  </button>
                )}
              </div>
            </div>

            {!!highlightItems.length && (
              <div className="ui-card p-4 md:p-5">
                <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-slate-500">Informações da oferta</h3>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {highlightItems.map((point, index) => (
                    <div key={index} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle size={15} className="mt-0.5 text-emerald-600" />
                      <span>{point}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {relatedProducts.length > 0 && (
          <section className="mt-8">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 mb-4">
              Produtos relacionados
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {relatedProducts.slice(0, 6).map((related) => (
                <ProductListCard key={related.id} product={related} ctaLabel="Ver oferta" />
              ))}
            </div>
          </section>
        )}
      </div>

    </div>
  );
}
