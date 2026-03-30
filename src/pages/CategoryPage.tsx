import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import {
  PRODUCT_CATEGORIES,
  getCanonicalCategory,
  getCategoryDisplayDescription,
  getCategorySlug,
} from '@/src/lib/categories';
import { ChevronRight, Loader2, Sparkles } from 'lucide-react';

export function CategoryPage() {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  const canonicalCategory = useMemo(() => getCanonicalCategory(categorySlug), [categorySlug]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProducts() {
      if (!canonicalCategory) return;
      setLoading(true);

      const { data, error } = await supabase
        .from('products')
        .select('id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,created_at')
        .eq('category', canonicalCategory)
        .order('created_at', { ascending: false })
        .limit(24);

      if (!error && data) setProducts(data as Product[]);
      setLoading(false);
    }

    fetchProducts();
  }, [canonicalCategory]);

  const seo = useMemo(() => {
    if (!canonicalCategory) return null;

    const title = `${canonicalCategory} em Oferta | Rede Brasil Ofertas`;
    const description = getCategoryDisplayDescription(canonicalCategory);
    const canonicalUrl = `${window.location.origin}/categoria/${getCategorySlug(canonicalCategory)}`;
    const itemListSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: canonicalCategory,
      description,
      url: canonicalUrl,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: products.slice(0, 12).map((product, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${window.location.origin}/${product.slug}`,
          name: product.name,
        })),
      },
    };

    return { title, description, canonicalUrl, itemListSchema };
  }, [canonicalCategory, products]);

  if (!canonicalCategory) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-16">
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center shadow-sm">
          <h1 className="text-2xl font-black text-slate-900 mb-2">Categoria não encontrada</h1>
          <p className="text-slate-500 mb-6">Escolha uma categoria válida para ver as ofertas.</p>
          <Link to="/" className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-white font-black text-sm">
            Voltar para a home <ChevronRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  const categoryCards = PRODUCT_CATEGORIES.map((category) => ({
    name: category,
    slug: getCategorySlug(category),
    active: category === canonicalCategory,
  }));

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 pt-3 pb-8 md:py-10">
      {seo && (
        <Helmet>
          <title>{seo.title}</title>
          <meta name="description" content={seo.description} />
          <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
          <link rel="canonical" href={seo.canonicalUrl} />
          <meta property="og:type" content="website" />
          <meta property="og:title" content={seo.title} />
          <meta property="og:description" content={seo.description} />
          <meta property="og:url" content={seo.canonicalUrl} />
          <meta property="og:image" content={`${window.location.origin}/og-image.jpg`} />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={seo.title} />
          <meta name="twitter:description" content={seo.description} />
          <meta name="twitter:image" content={`${window.location.origin}/og-image.jpg`} />
          <script type="application/ld+json">{JSON.stringify(seo.itemListSchema)}</script>
        </Helmet>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 p-4 md:p-7 mb-5 md:mb-8 shadow-sm">
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.35em] text-blue-600 mb-2">
          <Sparkles size={12} />
          Categoria
        </div>
        <div className="max-w-3xl">
          <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-tight text-slate-900 mb-2">
            {canonicalCategory}
          </h1>
          <p className="text-sm md:text-base text-slate-500 leading-relaxed max-w-2xl">
            {getCategoryDisplayDescription(canonicalCategory)}
          </p>
        </div>
      </div>

      <div className="mb-6 md:mb-8 -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {categoryCards.map((category) => (
            <Link
              key={category.slug}
              to={`/categoria/${category.slug}`}
              className={`shrink-0 px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold sm:font-black uppercase tracking-[0.18em] sm:tracking-widest border transition-all whitespace-nowrap ${
                category.active
                  ? 'bg-primary border-primary text-white shadow-sm'
                  : 'bg-white border-gray-100 text-slate-500 hover:border-gray-200 hover:text-slate-800'
              }`}
            >
              {category.name}
            </Link>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-24 flex items-center justify-center text-slate-500 gap-3">
          <Loader2 className="animate-spin" size={20} />
          Carregando ofertas...
        </div>
      ) : products.length > 0 ? (
        <div className="flex flex-col gap-6">
          {products.map((product) => (
            <ProductListCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-12 text-center">
          <h2 className="text-2xl font-black text-slate-900 mb-2">Ainda não há ofertas nessa categoria</h2>
          <p className="text-slate-500 mb-6">Estamos sempre adicionando novas promoções. Volte em breve.</p>
          <Link to="/" className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-white font-black text-sm">
            Ver ofertas da home <ChevronRight size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
