import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Search, Ticket, Zap } from 'lucide-react';
import { CouponCard } from '@/src/components/CouponCard';

type CouponRow = {
  id: string;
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

function isCouponWithCode(code: string) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

export function Coupons() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStore, setSelectedStore] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCoupons() {
      setLoading(true);
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
      if (!error && data) {
        setCoupons((data as CouponRow[]) || []);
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

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-5 py-2 md:space-y-6 md:py-4">
      <Helmet>
        <title>Cupons quentes | Rede Brasil Ofertas</title>
        <meta name="description" content="Cupons e ofertas com ativação rápida para clicar e economizar." />
        <link rel="canonical" href={`${window.location.origin}/cupons`} />
      </Helmet>

      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1 rounded-full border border-[#ffd8b8] bg-[#fff3e8] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#c04e00]">
              <Zap size={11} />
              Cupons ativos
            </div>
            <h1 className="mt-2 text-[1.8rem] leading-[1.03] font-extrabold tracking-tight text-slate-950 md:text-[2.15rem]">Cupons e ofertas para usar agora</h1>
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border border-[#d7e6f8] bg-[#eef5ff] px-3 py-1.5 text-xs font-extrabold text-[#1d4ed8]">
            <Ticket size={12} />
            {filteredCoupons.length} disponíveis
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar loja, cupom ou benefício"
            className="h-11 w-full rounded-xl border border-slate-200 bg-[#f8fafc] pl-11 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-[#90b7e9] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setSelectedStore(null)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] ${
              !selectedStore ? 'border-[#0a2942] bg-[#0a2942] text-white' : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            Todas
          </button>
          {stores.map((store) => (
            <button
              key={store}
              onClick={() => setSelectedStore(store)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] ${
                selectedStore === store ? 'border-[#0a2942] bg-[#0a2942] text-white' : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {store}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : filteredCoupons.length > 0 ? (
        <div className="space-y-3">
          {filteredCoupons.map((coupon) => (
            <CouponCard key={coupon.id} coupon={coupon} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center text-slate-500">Nenhum cupom encontrado.</div>
      )}
    </div>
  );
}
