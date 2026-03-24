import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/src/lib/supabase';
import { Ticket, Search, ShoppingBag } from 'lucide-react';
import { motion } from 'motion/react';
import { CouponCard } from '@/src/components/CouponCard';

export function Coupons() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStore, setSelectedStore] = useState<string | null>(null);

  const stores = ['Amazon', 'Shopee', 'Mercado Livre', 'Magalu', 'AliExpress', 'Samsung'];

  useEffect(() => {
    async function fetchCoupons() {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setCoupons(data);
      }
      setLoading(false);
    }

    fetchCoupons();
  }, []);

  const filteredCoupons = coupons.filter(coupon => {
    const matchesSearch = coupon.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          coupon.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStore = selectedStore ? coupon.store === selectedStore : true;
    return matchesSearch && matchesStore;
  });

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <Helmet>
        <title>Cupons de Desconto Shopee, Amazon e Mercado Livre | Rede Brasil Ofertas</title>
        <meta name="description" content="Pegue os melhores cupons de desconto ativos para Shopee, Amazon, Magalu e outras grandes lojas. Cupons atualizados e verificados para você economizar em 2024!" />
        
        <meta property="og:title" content="Cupons de Desconto Verificados - Rede Brasil Ofertas" />
        <meta property="og:description" content="Economize agora com os melhores cupons de desconto da web. Atualizados diariamente!" />
        <meta property="og:type" content="website" />
      </Helmet>

      <div className="space-y-8">
        {/* Header Section */}
        <div className="bg-gray-900 rounded-[2.5rem] p-8 md:p-12 text-white relative overflow-hidden">
          <div className="absolute -right-12 -top-12 opacity-10 rotate-12">
            <Ticket size={240} />
          </div>
          <div className="relative z-10 max-w-xl">
            <h1 className="text-3xl md:text-5xl font-black mb-4 tracking-tight leading-tight">
              Cupons de Desconto <br />
              <span className="text-primary">Para Você Economizar</span>
            </h1>
            <p className="text-gray-400 text-lg font-medium mb-8">
              Garimpamos os melhores códigos promocionais para você usar nas suas lojas favoritas.
            </p>
            
            {/* Search Bar */}
            <div className="relative group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary transition-colors" size={20} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Busque por loja ou produto..."
                className="w-full bg-white/10 border-2 border-transparent focus:border-primary/30 focus:bg-white rounded-2xl py-4 pl-12 pr-6 outline-none transition-all text-sm font-bold placeholder:text-gray-500 text-white focus:text-gray-900"
              />
            </div>
          </div>
        </div>

        {/* Store Filter Bar */}
        <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar scrollbar-hide">
          <button
            onClick={() => setSelectedStore(null)}
            className={`px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest whitespace-nowrap transition-all border-2 ${
              !selectedStore ? 'bg-primary border-primary text-gray-900 shadow-xl shadow-yellow-100' : 'bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100'
            }`}
          >
            Todas as Lojas
          </button>
          {stores.map((store) => (
            <button
              key={store}
              onClick={() => setSelectedStore(store)}
              className={`px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest whitespace-nowrap transition-all border-2 ${
                selectedStore === store ? 'bg-primary border-primary text-gray-900 shadow-xl shadow-yellow-100' : 'bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100'
              }`}
            >
              {store}
            </button>
          ))}
        </div>

        {/* Coupons List */}
        {loading ? (
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 animate-pulse flex gap-8">
                <div className="bg-gray-200 w-20 h-20 rounded-2xl shrink-0"></div>
                <div className="flex-grow space-y-4">
                  <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {filteredCoupons.map((coupon) => (
              <CouponCard key={coupon.id} coupon={coupon} />
            ))}
          </div>
        )}

        {!loading && filteredCoupons.length === 0 && (
          <div className="text-center py-32 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
            <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Ticket size={40} className="text-gray-300" />
            </div>
            <h3 className="text-2xl font-black text-gray-900 mb-2">Nenhum cupom encontrado</h3>
            <p className="text-gray-500 max-w-md mx-auto font-medium">
              Tente buscar por outros termos ou selecione outra loja.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
