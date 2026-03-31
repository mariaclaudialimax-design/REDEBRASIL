import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
          url: `${window.location.origin}/${product.slug || product.id}`,
          name: product.name,
        })),
      },
    };

    return { title, description, canonicalUrl, itemListSchema };
  }, [canonicalCategory, products]);

  if (!canonicalCategory) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-12">
        <div className="ui-card p-8 text-center">
          <h1 className="text-2xl font-semibold text-slate-900">Categoria não encontrada</h1>
          <p className="mt-2 text-slate-500">Escolha uma categoria válida para ver ofertas.</p>
          <Link to="/" className="ui-btn-primary mt-6 px-4 py-2.5 text-sm">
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
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-3 md:py-6">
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

      <div className="ui-card mb-4 p-4 md:p-5">
        <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
          <Sparkles size={12} />
          Categoria
        </div>
        <h1 className="mt-3 text-2xl md:text-4xl font-semibold tracking-tight text-slate-900">
          {canonicalCategory}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          {getCategoryDisplayDescription(canonicalCategory)}
        </p>
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {categoryCards.map((category) => (
          <Link
            key={category.slug}
            to={`/categoria/${category.slug}`}
            className={`ui-chip shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
              category.active ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f3f3f3]'
            }`}
          >
            {category.name}
          </Link>
        ))}
      </div>

      {loading ? (
        <div className="py-20 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="animate-spin" size={18} />
          Carregando ofertas...
        </div>
      ) : products.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">{products.length} ofertas nesta categoria</div>
          <div className="flex flex-col gap-4">
          {products.map((product) => (
            <ProductListCard key={product.id} product={product} />
          ))}
          </div>
        </div>
      ) : (
        <div className="ui-card p-12 text-center">
          <h2 className="text-2xl font-semibold text-slate-900">Ainda sem ofertas nessa categoria</h2>
          <p className="mt-2 text-slate-500">Estamos adicionando novas promoções o tempo todo.</p>
          <Link to="/" className="ui-btn-primary mt-6 px-4 py-2.5 text-sm">
            Ver ofertas da home <ChevronRight size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
