import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Search, Ticket, Zap, LayoutGrid } from 'lucide-react';
import { CouponCard } from '@/src/components/CouponCard';

type CouponRow = {
  id: string;
  slug?: string;
  title?: string;
  code: string;
  description?: string;
  store?: string;
  platform?: string;
  affiliate_url: string;
  discount_value?: string;
  expiry_date?: string;
  created_at?: string;
};

function normalizeText(value: string) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function Coupons() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStore, setSelectedStore] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCoupons() {
      setLoading(true);
      try {
        const response = await fetch('/api/public-coupons?type=all&limit=200');
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'Falha ao carregar cupons.');
        setCoupons((payload?.coupons as CouponRow[]) || []);
      } catch (_error) {
        setCoupons([]);
      }
      setLoading(false);
    }

    fetchCoupons();
  }, []);

  const stores = useMemo(() => {
    const dynamicStores = Array.from(new Set(coupons.map((c) => c.store || c.platform).filter(Boolean))) as string[];
    return dynamicStores.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [coupons]);

  const filteredCoupons = useMemo(() => {
    const q = normalizeText(searchQuery);
    return coupons.filter((coupon) => {
      const couponStore = coupon.store || coupon.platform || '';
      if (selectedStore && couponStore !== selectedStore) return false;
      if (!q) return true;

      const haystack = [coupon.title, coupon.description, coupon.code, couponStore, coupon.discount_value]
        .map((value) => normalizeText(String(value || '')))
        .join(' ');

      return haystack.includes(q);
    });
  }, [coupons, searchQuery, selectedStore]);

  const faqSchema = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Como usar cupons de desconto no Rede Brasil Ofertas?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Escolha o cupom, copie o código e acesse a loja parceira pelo botão. Depois, aplique o código no checkout da loja.',
          },
        },
        {
          '@type': 'Question',
          name: 'Os cupons são atualizados diariamente?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Sim. A lista de cupons e ofertas é atualizada continuamente, com revisão de validade e novas campanhas ao longo do dia.',
          },
        },
      ],
    }),
    [],
  );

  const listSchema = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: coupons.slice(0, 24).map((coupon, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${window.location.origin}/cupons/${encodeURIComponent(String(coupon.slug || coupon.id || ''))}`,
        name: coupon.title || coupon.description || 'Cupom de desconto',
      })),
    }),
    [coupons],
  );

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 md:px-8 py-8 space-y-12">
      <Helmet>
        <title>Cupons de Desconto Atualizados | Rede Brasil</title>
        <meta
          name="description"
          content="Encontre cupons de desconto atualizados para as maiores lojas do Brasil. Economia real e códigos verificados."
        />
        <link rel="canonical" href={`${window.location.origin}/cupons`} />
        <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
        <script type="application/ld+json">{JSON.stringify(listSchema)}</script>
      </Helmet>

      {/* Header Section */}
      <section className="space-y-8">
        <div className="space-y-4">
           <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-50 border border-slate-100 rounded text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              <Ticket size={12} /> {filteredCoupons.length} Cupons Disponíveis
           </div>
           <h1 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight">Hub de Cupons</h1>
           <p className="max-w-2xl text-slate-500 font-medium">
             Encontre os melhores códigos promocionais e ofertas verificadas para economizar nas maiores lojas do país.
           </p>
        </div>

        <div className="grid md:grid-cols-[1fr_auto] gap-4 items-center border-t border-slate-100 pt-8">
          <div className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-slate-900 transition-colors" size={18} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar loja ou benefício..."
              className="h-12 w-full border border-slate-200 bg-slate-50 pl-11 pr-4 rounded-lg text-sm font-medium focus:outline-none focus:border-slate-400 focus:bg-white transition-all"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-2">
            <button
              onClick={() => setSelectedStore(null)}
              className={`shrink-0 px-4 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider border transition-all ${
                !selectedStore ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
              }`}
            >
              Todas as Lojas
            </button>
            {stores.map((store) => (
              <button
                key={store}
                onClick={() => setSelectedStore(store)}
                className={`shrink-0 px-4 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider border transition-all ${
                  selectedStore === store ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                }`}
              >
                {store}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Grid */}
      {loading ? (
        <div className="grid gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse border border-slate-100 bg-slate-50 rounded-lg" />
          ))}
        </div>
      ) : filteredCoupons.length > 0 ? (
        <div className="grid gap-6">
          {filteredCoupons.map((coupon) => (
            <CouponCard key={coupon.id} coupon={coupon} />
          ))}
        </div>
      ) : (
        <div className="py-24 text-center border border-dashed border-slate-200 rounded-xl">
           <h3 className="text-lg font-bold text-slate-900">Nenhum cupom encontrado</h3>
           <p className="text-sm text-slate-400 mt-1">Tente ajustar sua pesquisa ou filtro de loja.</p>
        </div>
      )}

      {/* SEO Content */}
      <section className="pt-16 border-t border-slate-100 grid md:grid-cols-2 gap-12">
        <div className="space-y-4">
           <h2 className="text-lg font-bold text-slate-900">Economia Verificada</h2>
           <p className="text-sm text-slate-500 leading-relaxed font-medium">
             Nossa equipe trabalha diariamente para validar cada cupom e oferta listada aqui. 
             Focamos em parcerias diretas com as maiores plataformas para garantir que você tenha acesso aos melhores descontos do mercado.
           </p>
        </div>
        <div className="space-y-4">
           <h2 className="text-lg font-bold text-slate-900">Dicas de Uso</h2>
           <p className="text-sm text-slate-500 leading-relaxed font-medium">
             Sempre verifique as condições de cada cupom, como valor mínimo de compra ou categorias selecionadas. 
             Ao clicar em "Pegar Cupom", o código será copiado automaticamente para sua área de transferência.
           </p>
        </div>
      </section>
    </div>
  );
}
