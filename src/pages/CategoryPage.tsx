import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { PRODUCT_CATEGORIES, getCanonicalCategory, getCategoryDisplayDescription, getCategorySlug } from '@/src/lib/categories';
import { getCategoryFaq, getCategoryGuides, getRelatedCategoryLinks } from '@/src/lib/organicSeo';
import { ChevronRight, Loader2, Sparkles, LayoutGrid } from 'lucide-react';

function getDiscountPercent(product: Product) {
  const oldPrice = Number(product.old_price || 0);
  const currentPrice = Number(product.price || 0);
  if (!oldPrice || !currentPrice || oldPrice <= currentPrice) return 0;
  return Math.round((1 - currentPrice / oldPrice) * 100);
}

function buildCategorySchemas(canonicalCategory: string, canonicalUrl: string, products: Product[], faq: Array<{ question: string; answer: string }>) {
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${window.location.origin}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: canonicalCategory,
        item: canonicalUrl,
      },
    ],
  };

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Ofertas de ${canonicalCategory}`,
    itemListElement: products.slice(0, 12).map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `${window.location.origin}/${product.slug || product.id}`,
      name: product.name,
    })),
  };

  const faqSchema = faq.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      }
    : null;

  return { breadcrumbSchema, itemListSchema, faqSchema };
}

export function CategoryPage() {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  const canonicalCategory = useMemo(() => getCanonicalCategory(categorySlug), [categorySlug]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProducts() {
      if (!canonicalCategory) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/products?category=${encodeURIComponent(canonicalCategory)}&limit=48`);
        const payload = await res.json();
        if (res.ok && payload.data) setProducts(payload.data);
      } catch (e) {
        console.error('Fetch error:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchProducts();
  }, [canonicalCategory]);

  const seo = useMemo(() => {
    if (!canonicalCategory) return null;
    const title = `${canonicalCategory} em Oferta | Rede Brasil Ofertas`;
    const description = getCategoryDisplayDescription(canonicalCategory);
    const canonicalUrl = `${window.location.origin}/categoria/${getCategorySlug(canonicalCategory)}`;
    return { title, description, canonicalUrl };
  }, [canonicalCategory]);

  const faqItems = useMemo(() => getCategoryFaq(canonicalCategory), [canonicalCategory]);
  const guideIntents = useMemo(() => getCategoryGuides(canonicalCategory), [canonicalCategory]);
  const relatedCategories = useMemo(() => getRelatedCategoryLinks(canonicalCategory, 4), [canonicalCategory]);

  const highlights = useMemo(() => {
    const sortedByDiscount = [...products]
      .map((item) => ({ ...item, discount: getDiscountPercent(item) }))
      .sort((a, b) => b.discount - a.discount);

    return {
      withDiscount: sortedByDiscount.filter((item) => item.discount > 0).slice(0, 4),
      affordable: [...products].sort((a, b) => Number(a.price || 0) - Number(b.price || 0)).slice(0, 4),
    };
  }, [products]);

  const schemas = useMemo(() => {
    if (!canonicalCategory || !seo) return null;
    return buildCategorySchemas(canonicalCategory, seo.canonicalUrl, products, faqItems);
  }, [canonicalCategory, seo, products, faqItems]);

  if (!canonicalCategory) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-12 text-center">
        <h1 className="text-2xl font-bold">Categoria não encontrada</h1>
        <Link to="/" className="text-slate-900 font-bold block mt-4">Voltar para a home</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 md:px-8 py-8 space-y-10">
      {seo && (
        <Helmet>
          <title>{seo.title}</title>
          <meta name="description" content={seo.description} />
          <meta name="robots" content="index,follow,max-image-preview:large" />
          <link rel="canonical" href={seo.canonicalUrl} />
          <meta property="og:title" content={seo.title} />
          <meta property="og:description" content={seo.description} />
          <meta property="og:url" content={seo.canonicalUrl} />
          <meta property="og:type" content="website" />
          {schemas ? <script type="application/ld+json">{JSON.stringify(schemas.breadcrumbSchema)}</script> : null}
          {schemas ? <script type="application/ld+json">{JSON.stringify(schemas.itemListSchema)}</script> : null}
          {schemas?.faqSchema ? <script type="application/ld+json">{JSON.stringify(schemas.faqSchema)}</script> : null}
        </Helmet>
      )}

      {/* Header / Intro Section */}
      <div className="space-y-6">
        <nav className="text-[10px] font-bold text-slate-400 flex items-center gap-2 uppercase tracking-widest">
          <Link to="/" className="hover:text-slate-900 transition-colors">Home</Link>
          <ChevronRight size={12} className="shrink-0" />
          <span className="text-slate-900">{canonicalCategory}</span>
        </nav>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-slate-50 border border-slate-100 rounded text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            <LayoutGrid size={12} /> Categoria
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight">{canonicalCategory}</h1>
          <p className="max-w-3xl text-sm md:text-base text-slate-500 font-medium leading-relaxed">
            {getCategoryDisplayDescription(canonicalCategory)}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-100">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Ofertas Hoje</div>
            <div className="text-2xl font-black text-slate-900">{products.length}</div>
          </div>
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-100">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Maiores Descontos</div>
            <div className="text-2xl font-black text-slate-900">{highlights.withDiscount.length}</div>
          </div>
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar">
        {PRODUCT_CATEGORIES.map((c) => (
          <Link
            key={c}
            to={`/categoria/${getCategorySlug(c)}`}
            className={`shrink-0 px-5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all border ${
              c === canonicalCategory 
                ? 'bg-slate-900 text-white border-slate-900' 
                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
            }`}
          >
            {c}
          </Link>
        ))}
      </div>

      {/* Main List */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-4 text-slate-400">
          <Loader2 className="animate-spin" size={32} />
          <span className="text-xs font-bold uppercase tracking-widest">Buscando melhores preços...</span>
        </div>
      ) : products.length > 0 ? (
        <div className="space-y-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
             <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Lista de Ofertas</h2>
             <span className="text-[10px] font-bold text-slate-400">{products.length} ITENS</span>
          </div>
          <div className="flex flex-col gap-6">
            {products.map((p) => <ProductListCard key={p.id} product={p} />)}
          </div>
          
          {/* FAQ / Content Section */}
          {faqItems.length > 0 && (
            <div className="pt-16 space-y-8">
              <h2 className="text-2xl font-bold text-slate-900">Perguntas Frequentes</h2>
              <div className="grid gap-4">
                {faqItems.map((item) => (
                  <details key={item.question} className="group bg-slate-50 rounded-lg border border-slate-100 overflow-hidden">
                    <summary className="p-5 cursor-pointer flex items-center justify-between text-sm font-bold text-slate-900 group-open:bg-white transition-colors">
                      {item.question}
                      <ChevronRight size={16} className="group-open:rotate-90 transition-transform" />
                    </summary>
                    <div className="p-5 pt-0 text-sm text-slate-600 leading-relaxed bg-white">
                      {item.answer}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="py-24 text-center space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Nenhuma oferta ativa no momento</h2>
          <Link to="/" className="text-sm font-bold text-slate-500 hover:text-slate-900">Voltar para a página inicial</Link>
        </div>
      )}

      {/* Related Content */}
      {relatedCategories.length > 0 && (
        <div className="pt-12 border-t border-slate-100 space-y-4">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Explorar Relacionados</h3>
          <div className="flex flex-wrap gap-2">
            {relatedCategories.map((related) => (
              <Link
                key={related.href}
                to={related.href}
                className="px-4 py-1.5 rounded-md border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                {related.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
