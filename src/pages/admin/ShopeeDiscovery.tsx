import React, { useState } from 'react';
import { 
  Search, ShoppingBag, TrendingUp, Link as LinkIcon, 
  Plus, Loader2, ExternalLink, Percent, Zap, Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cleanProductTitle } from '@/src/lib/utils';

export function ShopeeDiscovery() {
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<any[]>([]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch('/api/shopee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getOfferList',
          params: { keyword: searchTerm, limit: 12 }
        })
      });
      const data = await response.json();
      const rawProducts = data.data?.shopeeOfferV2?.nodes || [];
      
      // Limpeza Inteligente dos Títulos
      setProducts(rawProducts.map((p: any) => ({
        ...p,
        offerName: cleanProductTitle(p.offerName)
      })));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="space-y-6">
      {/* Header Compacto e Profissional */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-900 p-6 rounded-2xl shadow-2xl border border-white/5 relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1">
             <ShoppingBag className="text-primary" size={18} />
             <span className="font-bold uppercase tracking-widest text-[10px] text-gray-400">Hub Shopee</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Mineração de Ofertas</h2>
        </div>
        
        <form onSubmit={handleSearch} className="relative w-full md:w-96 z-10">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
          <input 
            type="text" 
            placeholder="Buscar na Shopee..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-28 py-2.5 bg-white/10 border border-white/10 rounded-xl text-white text-sm font-medium outline-none focus:ring-2 focus:ring-primary/50 focus:bg-white/20 transition-all"
          />
          <button 
            type="submit"
            disabled={loading}
            className="absolute right-1.5 top-1.5 bottom-1.5 bg-primary text-gray-900 px-4 rounded-lg font-bold text-[10px] uppercase tracking-wider hover:bg-white transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 className="animate-spin" size={14} /> : 'Procurar'}
          </button>
        </form>
      </div>

      {/* Grid de Resultados - Cards Mais Compactos */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <AnimatePresence>
          {products.map((product, idx) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.03 }}
              className="bg-white rounded-xl border border-gray-100 overflow-hidden hover:border-primary/50 hover:shadow-xl transition-all group flex flex-col"
            >
              <div className="relative aspect-square bg-gray-50">
                <img src={product.imageUrl} alt={product.offerName} className="w-full h-full object-cover grayscale-[20%] group-hover:grayscale-0 transition-all duration-500" />
                <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-white px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-tight flex items-center gap-1 border border-white/10">
                   <TrendingUp size={10} className="text-emerald-400" /> {product.commissionRate}%
                </div>
              </div>

              <div className="p-3 flex flex-col flex-grow">
                <h3 className="text-xs font-bold text-gray-800 line-clamp-2 mb-2 leading-tight h-8">
                  {product.offerName}
                </h3>

                <div className="mt-auto pt-2 border-t border-gray-50">
                  <div className="flex items-baseline justify-between mb-3">
                    <span className="text-[10px] text-gray-400 font-bold uppercase">Preço</span>
                    <span className="text-sm font-black text-gray-900">R$ {product.price}</span>
                  </div>

                  <div className="flex gap-1">
                    <button className="flex-grow bg-gray-900 text-white py-2 rounded-lg font-bold text-[9px] uppercase tracking-wider hover:bg-primary hover:text-gray-900 transition-all">
                      Importar
                    </button>
                    <a href={product.offerLink} target="_blank" className="p-2 bg-gray-50 text-gray-400 rounded-lg hover:bg-gray-100 transition-colors border border-gray-100">
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {products.length === 0 && !loading && (
        <div className="py-32 flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-3xl">
           <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
              <ShoppingBag size={24} />
           </div>
           <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gray-300">Aguardando pesquisa...</p>
        </div>
      )}

      {/* Footer Info Compacto */}
      <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
         <div className="w-8 h-8 bg-primary/20 rounded-lg flex items-center justify-center text-primary-dark">
            <Zap size={16} />
         </div>
         <p className="text-[11px] text-slate-500 font-medium">
            <span className="font-bold text-slate-900 uppercase tracking-tighter mr-1">Rastreio Ativo:</span>
            Cada importação gera automaticamente um <b>SubID</b> de rastreio para o seu Facebook CAPI.
         </p>
      </div>
    </div>
  );
}
