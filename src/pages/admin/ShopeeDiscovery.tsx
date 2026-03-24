import React, { useState } from 'react';
import { 
  Search, ShoppingBag, TrendingUp, Link as LinkIcon, 
  Plus, Loader2, ExternalLink, Percent, Zap, Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cleanProductTitle } from '@/src/lib/utils';

interface ShopeeDiscoveryProps {
  onImport?: (product: any) => void;
}

export function ShopeeDiscovery({ onImport }: ShopeeDiscoveryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<any[]>([]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    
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
      
      // Shopee GraphQL V2 returns nodes inside shopeeOfferV2
      const rawProducts = data.data?.shopeeOfferV2?.nodes || [];
      
      setProducts(rawProducts.map((p: any) => ({
        ...p,
        offerName: cleanProductTitle(p.offerName)
      })));
    } catch (err) {
      console.error('Shopee Search Error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Compacto e Profissional */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-900 p-6 rounded-2xl shadow-2xl border border-white/5 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl pointer-events-none" />
        
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1">
             <div className="bg-primary/20 p-1 rounded-md">
               <ShoppingBag className="text-primary" size={14} />
             </div>
             <span className="font-black uppercase tracking-widest text-[9px] text-gray-400">Motor de Mineração</span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight italic">Hub Shopee <span className="text-primary">Discovery</span></h2>
        </div>
        
        <form onSubmit={handleSearch} className="relative w-full md:w-96 z-10 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={18} />
          <input 
            type="text" 
            placeholder="O que vamos minerar hoje?..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-28 py-3 bg-white/5 border-2 border-white/10 rounded-xl text-white text-sm font-bold outline-none focus:border-primary/50 focus:bg-white/10 transition-all placeholder:text-gray-600"
          />
          <button 
            type="submit"
            disabled={loading}
            className="absolute right-2 top-2 bottom-2 bg-primary text-gray-900 px-4 rounded-lg font-black text-[9px] uppercase tracking-wider hover:bg-white transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 className="animate-spin text-gray-900" size={14} /> : 'Pesquisar'}
          </button>
        </form>
      </div>

      {/* Grid de Resultados */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <AnimatePresence mode="popLayout">
          {products.map((product, idx) => (
            <motion.div 
              key={idx}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ delay: idx * 0.03, type: 'spring', stiffness: 260, damping: 20 }}
              className="bg-white rounded-2xl border border-gray-100 overflow-hidden hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/5 transition-all group flex flex-col"
            >
              <div className="relative aspect-square bg-gray-50 overflow-hidden">
                <img 
                  src={product.imageUrl} 
                  alt={product.offerName} 
                  className="w-full h-full object-cover grayscale-[20%] group-hover:grayscale-0 group-hover:scale-110 transition-all duration-700" 
                />
                <div className="absolute top-2 left-2 flex flex-col gap-1">
                  <div className="bg-slate-900/80 backdrop-blur-md text-white px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest border border-white/10 flex items-center gap-1">
                     <TrendingUp size={10} className="text-primary" /> {product.commissionRate}% <span className="text-gray-400">Comissão</span>
                  </div>
                </div>
              </div>

              <div className="p-4 flex flex-col flex-grow">
                <h3 className="text-[11px] font-black text-slate-800 line-clamp-2 mb-3 leading-tight h-8">
                  {product.offerName}
                </h3>

                <div className="mt-auto space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] text-gray-400 font-black uppercase tracking-tighter">Valor Oferta</span>
                    <span className="text-sm font-black text-slate-900">R$ {parseFloat(product.price).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                  </div>

                  <div className="flex gap-1.5 pt-2 border-t border-gray-50">
                    <button 
                      onClick={() => onImport?.(product)}
                      className="flex-grow bg-slate-900 text-white py-2.5 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-primary hover:text-gray-900 transition-all shadow-lg active:scale-95"
                    >
                      Importar
                    </button>
                    <a 
                      href={product.offerLink} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-2.5 bg-gray-50 text-gray-400 rounded-xl hover:bg-gray-100 hover:text-slate-900 transition-colors border border-gray-100"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {products.length === 0 && !loading && (
        <div className="py-40 flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-[2.5rem] bg-white/50">
           <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300 mb-6 group-hover:scale-110 transition-transform">
              <ShoppingBag size={32} />
           </div>
           <p className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400 animate-pulse">Aguardando mineração de dados...</p>
        </div>
      )}

      {/* Footer Status Panel */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-white/5 shadow-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 opacity-10 -translate-y-1/2 translate-x-1/2">
           <Zap size={160} className="text-primary" />
        </div>
        <div className="flex items-center gap-6 relative z-10">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shadow-inner">
             <Zap size={24} className="animate-pulse" />
          </div>
          <div>
            <h4 className="text-white font-black italic uppercase tracking-tighter text-sm">Integração CAPI Ativa</h4>
            <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest leading-relaxed mt-1">
              Cada produto importado será rastreado via <span className="text-primary">SubID</span> para alimentar seu Pixel de Conversão.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
