import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Search, Ticket } from 'lucide-react';
import { CouponCard } from '@/src/components/CouponCard';

export function Coupons() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStore, setSelectedStore] = useState<string | null>(null);

  const stores = ['Amazon', 'Shopee', 'Mercado Livre', 'Magalu', 'AliExpress', 'Samsung'];

  useEffect(() => {
    async function fetchCoupons() {
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
      if (!error && data) setCoupons(data);
      setLoading(false);
    }

    fetchCoupons();
  }, []);

  const filteredCoupons = coupons.filter((coupon) => {
    const matchesSearch =
      coupon.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      coupon.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStore = selectedStore ? coupon.store === selectedStore : true;
    return matchesSearch && matchesStore;
  });

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 md:py-6 space-y-4">
      <Helmet>
        <title>Cupons de Desconto Shopee, Amazon e Mercado Livre | Rede Brasil Ofertas</title>
        <meta
          name="description"
          content="Pegue os melhores cupons de desconto ativos para Shopee, Amazon, Magalu e outras grandes lojas. Cupons atualizados e verificados para você economizar."
        />
        <link rel="canonical" href={`${window.location.origin}/cupons`} />
        <meta property="og:title" content="Cupons de Desconto Verificados - Rede Brasil Ofertas" />
        <meta property="og:description" content="Economize com cupons atualizados todos os dias." />
        <meta property="og:url" content={`${window.location.origin}/cupons`} />
        <meta property="og:type" content="website" />
      </Helmet>

      <section className="ui-card p-4 md:p-5 space-y-3">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
            <Ticket size={12} />
            Cupons ativos
          </div>
          <h1 className="text-2xl md:text-[2.6rem] leading-tight font-semibold tracking-tight text-slate-950">
            Cupons limpos, rápidos e verificados.
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Encontre cupom por loja ou por palavra-chave e aplique direto no checkout.
          </p>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por loja ou cupom..."
            className="h-11 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-10 pr-4 text-sm text-slate-800 outline-none transition-colors focus:border-[#d0d0d0] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setSelectedStore(null)}
            className={`ui-chip shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
              !selectedStore ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f3f3f3]'
            }`}
          >
            Todas
          </button>
          {stores.map((store) => (
            <button
              key={store}
              onClick={() => setSelectedStore(store)}
              className={`ui-chip shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                selectedStore === store ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-[#f3f3f3]'
              }`}
            >
              {store}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-[#ececec] bg-white" />
          ))}
        </div>
      ) : filteredCoupons.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">{filteredCoupons.length} cupons encontrados</div>
          <div className="grid grid-cols-1 gap-4">
            {filteredCoupons.map((coupon) => (
              <CouponCard key={coupon.id} coupon={coupon} />
            ))}
          </div>
        </div>
      ) : (
        <div className="ui-card text-center py-16 px-6">
          <h3 className="text-xl font-semibold text-slate-900">Nenhum cupom encontrado</h3>
          <p className="mt-2 text-slate-500">Tente outro termo ou selecione outra loja.</p>
        </div>
      )}
    </div>
  );
}
