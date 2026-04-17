import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { PRODUCT_CATEGORIES, getCanonicalCategory, getCategoryDisplayDescription, getCategorySlug } from '@/src/lib/categories';
import { getCategoryFaq, getCategoryGuides, getRelatedCategoryLinks } from '@/src/lib/organicSeo';
import { ChevronRight, Loader2, Sparkles } from 'lucide-react';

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
      <div className="mx-auto max-w-[1400px] px-4 py-12 text-center">
        <h1 className="text-2xl font-bold">Categoria nao encontrada</h1>
        <Link to="/" className="text-blue-600 block mt-4">Voltar para a home</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-3 md:py-6 space-y-6">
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
          <meta name="twitter:title" content={seo.title} />
          <meta name="twitter:description" content={seo.description} />
          {schemas ? <script type="application/ld+json">{JSON.stringify(schemas.breadcrumbSchema)}</script> : null}
          {schemas ? <script type="application/ld+json">{JSON.stringify(schemas.itemListSchema)}</script> : null}
          {schemas?.faqSchema ? <script type="application/ld+json">{JSON.stringify(schemas.faqSchema)}</script> : null}
        </Helmet>
      )}

      <nav className="text-xs font-semibold text-slate-500 flex items-center gap-2 overflow-hidden whitespace-nowrap">
        <Link to="/" className="hover:text-slate-900 shrink-0">Home</Link>
        <ChevronRight size={12} className="shrink-0" />
        <span className="text-slate-800 truncate min-w-0">{canonicalCategory}</span>
      </nav>

      <div className="ui-card p-4 md:p-6">
        <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
          <Sparkles size={12} /> Hub da categoria
        </div>
        <h1 className="display-hero mt-3 text-[1.75rem] text-slate-900 md:text-[2.75rem]">{canonicalCategory}</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600 font-medium">{getCategoryDisplayDescription(canonicalCategory)}</p>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Produtos listados</div>
            <div className="text-xl font-black text-slate-900 mt-1">{products.length}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Com desconto ativo</div>
            <div className="text-xl font-black text-slate-900 mt-1">{highlights.withDiscount.length}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Guias rapidos</div>
            <div className="text-xl font-black text-slate-900 mt-1">{guideIntents.length}</div>
          </div>
        </div>

        {guideIntents.length > 0 && (
          <div className="mt-5">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Guias de compra desta categoria</h2>
            <div className="flex flex-wrap gap-2">
              {guideIntents.map((guide) => (
                <Link
                  key={guide.search}
                  to={`/?search=${encodeURIComponent(guide.search)}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {guide.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mb-2 flex gap-2 overflow-x-auto pb-2 no-scrollbar">
        {PRODUCT_CATEGORIES.map((c) => (
          <Link
            key={c}
            to={`/categoria/${getCategorySlug(c)}`}
            className={`ui-chip shrink-0 px-4 py-2 text-[11px] font-black uppercase tracking-wider transition-all shadow-sm ${
              c === canonicalCategory ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {c}
          </Link>
        ))}
      </div>

      {relatedCategories.length > 0 && (
        <div className="ui-card p-4">
          <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Categorias relacionadas</h2>
          <div className="flex flex-wrap gap-2">
            {relatedCategories.map((related) => (
              <Link
                key={related.href}
                to={related.href}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {related.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-20 flex items-center justify-center gap-3 text-slate-500 font-bold">
          <Loader2 className="animate-spin" size={18} /> Carregando ofertas...
        </div>
      ) : products.length > 0 ? (
        <>
          <div className="space-y-4">
            <div className="text-[11px] font-black uppercase text-slate-400 tracking-widest">{products.length} ofertas encontradas</div>
            <div className="flex flex-col gap-4">
              {products.map((p) => <ProductListCard key={p.id} product={p} />)}
            </div>
          </div>

          {faqItems.length > 0 && (
            <section className="ui-card p-5">
              <h2 className="text-lg font-black text-slate-900">FAQ sobre {canonicalCategory}</h2>
              <div className="mt-3 space-y-2">
                {faqItems.map((item) => (
                  <details key={item.question} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <summary className="cursor-pointer text-sm font-bold text-slate-800">{item.question}</summary>
                    <p className="mt-2 text-sm text-slate-600">{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="ui-card p-12 text-center">
          <h2 className="text-2xl font-bold">Ainda sem ofertas nessa categoria</h2>
          <Link to="/" className="text-blue-600 block mt-4">Ver outras ofertas</Link>
        </div>
      )}
    </div>
  );
}
