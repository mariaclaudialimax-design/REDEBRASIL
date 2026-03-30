import React, { useState, useEffect } from 'react';
import { 
  Search, ShoppingBag, TrendingUp,
  Plus, Loader2, ExternalLink, Percent, Zap, Star, Tag,
  ChevronLeft, ChevronRight, Store, Award, Filter, LayoutGrid
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cleanProductTitle } from '@/src/lib/utils';

interface ShopeeDiscoveryProps {
  onImport?: (product: any) => void;
}

const TABS = [
  { id: 'top',       label: '🔥 Mais Vendidos',         listType: 2, isAMSOffer: false, desc: 'Top 50 mais vendidos' },
  { id: 'loja',      label: '💎 Oferta da Loja (AMS)',   listType: 2, isAMSOffer: true,  desc: 'Comissões de 60-83%' },
  { id: 'search',    label: '🔍 Busca Livre',            listType: null, isAMSOffer: false, desc: 'Pesquise por produto' },
  { id: 'searchams', label: '🎯 Alta Comissão',          listType: null, isAMSOffer: true, desc: 'Busca + comissão maior' },
];

export function ShopeeDiscovery({ onImport }: ShopeeDiscoveryProps) {
  const [activeTab, setActiveTab] = useState<string>('top');
  const [searchTerm, setSearchTerm] = useState('');
  const [minCommission, setMinCommission] = useState(0);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importingIdx, setImportingIdx] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [lastSearchParams, setLastSearchParams] = useState<any>(null);

  useEffect(() => {
    fetchProducts({ listType: 2, keyword: null, isAMSOffer: false, page: 1 });
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/shopee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getCategoryList' })
      });
      const data = await res.json();
      if (data.data?.categoryList?.nodes) {
        // Filtrar apenas categorias principais (parentId=0 ou sem parent)
        const rootCats = data.data.categoryList.nodes.filter((c: any) => !c.parentId || c.parentId === 0);
        setCategories(rootCats);
      }
    } catch (e) {
      console.error('Failed to fetch categories:', e);
    }
  };

  const fetchProducts = async ({ listType, keyword, isAMSOffer, page: pg = 1, catId = null }: {
    listType: number | null;
    keyword: string | null;
    isAMSOffer: boolean;
    page?: number;
    catId?: number | null;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    if (pg === 1) {
      setProducts([]);
      setMinCommission(0);
    }

    const params: any = { 
      keyword, 
      limit: 50, 
      sortType: 1, 
      listType: listType || 2, // Se nulo, usamos 2 para garantir resultados
      isAMSOffer: isAMSOffer || null, 
      page: pg,
      productCatId: catId || selectedCat || null
    };
    
    setLastSearchParams({ listType, keyword, isAMSOffer, catId });
    setPage(pg);

    try {
      const response = await fetch('/api/shopee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getOfferList', params })
      });

      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Erro na API');

      const rawProducts = data.data?.productOfferV2?.nodes || [];
      
      const mapped = rawProducts.map((p: any) => {
        const rawRate = parseFloat(p.commissionRate || '0');
        const commissionPercent = rawRate < 1 ? rawRate * 100 : rawRate;
        const discountPercent = p.priceDiscountRate || 0;
        const rawPriceStr = String(p.priceMin || '0').replace(/[^0-9.,]/g, '');
        const currentPrice = rawPriceStr.includes(',')
          ? parseFloat(rawPriceStr.replace(/\./g, '').replace(',', '.'))
          : parseFloat(rawPriceStr);
        
        // Calcula preço original (se tiver desconto)
        const oldPrice = discountPercent > 0 
          ? (currentPrice / (1 - (discountPercent / 100))) 
          : 0;

        return {
          ...p,
          offerName: cleanProductTitle(p.productName),
          offerLink: p.offerLink || p.productLink,
          price: currentPrice.toString(),
          old_price: oldPrice.toFixed(2),
          commission: commissionPercent,
          commissionDisplay: commissionPercent.toFixed(0) + '%',
          discount: discountPercent,
        };
      });

      if (pg === 1) {
        setProducts(mapped);
      } else {
        setProducts(prev => [...prev, ...mapped]);
      }
    } catch (err: any) {
      console.error('Shopee Search Error:', err);
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTabClick = (tab: typeof TABS[0]) => {
    setActiveTab(tab.id);
    setPage(1);
    fetchProducts({ listType: tab.listType, keyword: null, isAMSOffer: tab.isAMSOffer, page: 1, catId: selectedCat });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const tab = TABS.find(t => t.id === activeTab)!;
    fetchProducts({ listType: tab.listType, keyword: searchTerm.trim() || null, isAMSOffer: tab.isAMSOffer, page: 1, catId: selectedCat });
  };

  const handleCatChange = (catId: number | null) => {
    setSelectedCat(catId);
    const tab = TABS.find(t => t.id === activeTab)!;
    fetchProducts({ listType: tab.listType, keyword: searchTerm.trim() || null, isAMSOffer: tab.isAMSOffer, page: 1, catId });
  };

  const handleLoadMore = () => {
    if (lastSearchParams) {
      fetchProducts({ ...lastSearchParams, page: page + 1, catId: selectedCat });
    }
  };

  const handleImport = (product: any) => {
    onImport?.(product);
  };

  const filteredProducts = products.filter(p => p.commission >= minCommission);

  const getShopBadge = (shopType: number[]) => {
    if (!shopType || !shopType.length) return null;
    if (shopType.includes(1)) return { label: 'Mall', color: 'bg-red-500' };
    if (shopType.includes(4)) return { label: 'Preferred+', color: 'bg-blue-500' };
    if (shopType.includes(2)) return { label: 'Preferred', color: 'bg-sky-500' };
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 bg-gray-900 p-6 rounded-md shadow-sm border border-white/5 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl pointer-events-none" />

        <div className="flex items-center justify-between">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-1">
              <ShoppingBag className="text-primary" size={18} />
              <h2 className="text-white text-md font-bold uppercase tracking-wide">Hub Discovery</h2>
            </div>
            <p className="text-[9px] text-white/40 font-bold uppercase tracking-[0.3em]">
              Minerando {filteredProducts.length} itens — Pág {page} {selectedCat && '— Filtrado por Categoria'}
            </p>
          </div>
        </div>

        {/* Barra de Filtros Inteligentes */}
        <div className="flex flex-col gap-4">
          {/* Linha 1: Abas Principais */}
          <div className="flex flex-wrap gap-2">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab)}
                className={`px-4 py-2 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all border-2 ${
                  activeTab === tab.id
                    ? 'bg-primary border-primary text-white shadow-lg shadow-primary/20'
                    : 'bg-white/5 border-white/5 text-gray-400 hover:border-white/20'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Linha 2: Busca e Filtros refinados */}
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
            {/* Search */}
            <form onSubmit={handleSearch} className="relative flex-grow group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={16} />
              <input
                type="text"
                placeholder="Pesquisar..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-28 py-2.5 bg-white/5 border-2 border-white/10 rounded-md text-white text-sm outline-none focus:border-primary/50 transition-all"
              />
              <button type="submit" className="absolute right-2 top-1.5 bottom-1.5 bg-primary text-white px-4 rounded font-bold text-[9px] uppercase hover:bg-white transition-all disabled:opacity-50">
                Buscar
              </button>
            </form>

            {/* Categorias Selector */}
            <div className="flex items-center gap-2 bg-white/5 px-4 py-2.5 rounded-md border-2 border-white/10 min-w-[200px]">
              <LayoutGrid size={14} className="text-gray-500" />
              <select
                className="bg-transparent text-white text-[10px] font-bold uppercase outline-none cursor-pointer w-full"
                value={selectedCat || ''}
                onChange={e => handleCatChange(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="" className="bg-slate-900">Todas Categorias</option>
                {categories.map(cat => (
                  <option key={cat.categoryId} value={cat.categoryId} className="bg-slate-900">{cat.categoryName}</option>
                ))}
              </select>
            </div>

            {/* Comissão */}
            <div className="flex items-center gap-2 bg-white/5 px-4 py-2.5 rounded-md border-2 border-white/10 shrink-0">
              <Percent size={14} className="text-gray-500" />
              <select
                className="bg-transparent text-white text-[10px] font-bold uppercase outline-none cursor-pointer"
                value={minCommission}
                onChange={e => setMinCommission(Number(e.target.value))}
              >
                <option value="0"  className="bg-slate-900">Qualquer Comissão</option>
                <option value="20" className="bg-slate-900">+20% Mínimo</option>
                <option value="50" className="bg-slate-900">+50% Mínimo</option>
              </select>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="text-red-400 text-xs bg-red-900/20 border border-red-500/20 rounded-md px-4 py-2 mt-2">
            ⚠️ {errorMsg}
          </div>
        )}
      </div>

      {/* Grid de Resultados */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <AnimatePresence mode="popLayout">
          {filteredProducts.map((product, idx) => {
            const badge = getShopBadge(product.shopType);
            return (
            <motion.div
              key={`${product.productLink}-${idx}`}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ delay: Math.min(idx * 0.01, 0.3) }}
              className="bg-white rounded-[24px] border border-gray-100 overflow-hidden hover:border-primary/50 hover:shadow-2xl transition-all group flex flex-col"
            >
              <div className="relative aspect-square bg-gray-50 overflow-hidden">
                <img src={product.imageUrl} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                
                {/* Badge Comissão Elite */}
                <div className="absolute top-3 left-3 px-2 py-1 bg-gray-900/90 backdrop-blur-md rounded-lg border border-white/10 text-[9px] font-black text-primary flex items-center gap-1.5 shadow-xl">
                  <TrendingUp size={10} /> {product.commissionDisplay}
                </div>

                {/* Badge Desconto Blue Royal Standard */}
                {product.discount > 0 && (
                  <div className="absolute top-3 right-3 bg-emerald-500/10 backdrop-blur-md text-emerald-600 border border-emerald-500/20 px-2 py-1 rounded-lg text-[9px] font-black shadow-sm">
                    {product.discount}% OFF
                  </div>
                )}

                {/* Badges Info Shop */}
                <div className="absolute bottom-3 left-3 flex flex-col gap-1">
                  {badge && (
                    <div className={`${badge.color} text-white px-2 py-1 rounded-lg text-[8px] font-black uppercase flex items-center gap-1 shadow-md border border-white/10`}>
                      <Award size={9} /> {badge.label}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 flex flex-col flex-grow">
                <h3 className="text-[12px] font-bold text-slate-800 line-clamp-2 h-9 mb-2 leading-tight capitalize">
                  {(product.offerName || '').toLowerCase()}
                </h3>
                
                <div className="flex items-center gap-2 mb-4 text-[9px] text-gray-400 font-bold uppercase tracking-widest whitespace-nowrap overflow-hidden">
                  {product.shopName && <span className="flex items-center gap-1 truncate"><Store size={9}/>{product.shopName}</span>}
                  {product.ratingStar && parseFloat(product.ratingStar) > 0 && (
                    <span className="flex items-center gap-1 text-yellow-500"><Star size={9} className="fill-current"/>{parseFloat(product.ratingStar).toFixed(1)}</span>
                  )}
                </div>

                <div className="mt-auto space-y-4">
                  <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                    <span className="text-[9px] text-slate-400 font-black uppercase tracking-tighter">Oferta</span>
                    <span className="text-[14px] font-black text-slate-900 group-hover:text-primary transition-colors tracking-tighter">
                      {parseFloat(product.old_price) > parseFloat(product.price) && (
                        <span className="text-[10px] text-gray-300 line-through mr-1.5 font-bold">R$ {parseFloat(product.old_price).toFixed(0)}</span>
                      )}
                      R$ {parseFloat(product.price).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleImport(product)}
                      className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-primary hover:text-white transition-all active:scale-95 shadow-lg shadow-slate-900/10"
                    >
                      Importar
                    </button>
                    <a 
                      href={product.offerLink} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-3 bg-gray-50 text-gray-400 rounded-xl hover:bg-blue-50 hover:text-blue-600 border border-gray-100 transition-colors"
                    >
                      <ExternalLink size={14}/>
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          )})}
        </AnimatePresence>
      </div>

      {/* Load More */}
      {filteredProducts.length >= 48 && !loading && (
        <div className="flex justify-center pt-4">
          <button
            onClick={handleLoadMore}
            className="flex items-center gap-3 px-10 py-4 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-primary hover:text-white transition-all border border-white/5 shadow-xl shadow-slate-900/20 active:scale-95"
          >
            Carregar Página {page + 1}
          </button>
        </div>
      )}

      {loading && (
        <div className="py-20 flex items-center justify-center gap-3 text-gray-400">
          <Loader2 className="animate-spin text-primary" size={20} />
          <span className="text-xs uppercase tracking-widest font-bold">Minerando Shopee...</span>
        </div>
      )}
    </div>
  );
}
