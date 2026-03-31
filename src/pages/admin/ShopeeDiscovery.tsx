import React, { useEffect, useState } from 'react';
import { cleanProductTitle } from '@/src/lib/utils';
import { ExternalLink, Loader2, Search, ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface ShopeeDiscoveryProps {
  onImport?: (product: any) => void;
}

const TABS = [
  { id: 'top', label: 'Mais vendidos', listType: 2, isAMSOffer: false },
  { id: 'loja', label: 'Oferta AMS', listType: 2, isAMSOffer: true },
  { id: 'search', label: 'Busca livre', listType: null, isAMSOffer: false },
  { id: 'searchams', label: 'Busca alta comissão', listType: null, isAMSOffer: true },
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
  const [page, setPage] = useState(1);
  const [lastSearchParams, setLastSearchParams] = useState<any>(null);

  useEffect(() => {
    fetchProducts({ listType: 2, keyword: null, isAMSOffer: false, page: 1 });
    fetchCategories();
  }, []);

  async function parseApiJson(response: Response) {
    const raw = await response.text();
    if (!raw || !raw.trim()) {
      throw new Error(
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'API /api/shopee indisponível no Vite puro. Em localhost, rode com Cloudflare Pages Functions (wrangler) para testar o hub da Shopee.'
          : 'Resposta vazia da API.'
      );
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error(
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'Resposta não-JSON de /api/shopee no localhost. Provável falta de runtime das Functions.'
          : 'Resposta inválida da API.'
      );
    }
  }

  async function fetchCategories() {
    try {
      const res = await fetch('/api/shopee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getCategoryList' }),
      });
      const data = await parseApiJson(res);
      if (data.data?.categoryList?.nodes) {
        setCategories(data.data.categoryList.nodes.filter((c: any) => !c.parentId || c.parentId === 0));
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erro ao carregar categorias';
      console.error('categories error', e);
      setErrorMsg(message);
    }
  }

  async function fetchProducts({
    listType,
    keyword,
    isAMSOffer,
    page: pg = 1,
    catId = null,
  }: {
    listType: number | null;
    keyword: string | null;
    isAMSOffer: boolean;
    page?: number;
    catId?: number | null;
  }) {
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
      listType: listType || 2,
      isAMSOffer: isAMSOffer || null,
      page: pg,
      productCatId: catId || selectedCat || null,
    };

    setLastSearchParams({ listType, keyword, isAMSOffer, catId });
    setPage(pg);

    try {
      const response = await fetch('/api/shopee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getOfferList', params }),
      });
      const data = await parseApiJson(response);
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
        const oldPrice = discountPercent > 0 ? currentPrice / (1 - discountPercent / 100) : 0;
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

      if (pg === 1) setProducts(mapped);
      else setProducts((prev) => [...prev, ...mapped]);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleTabClick(tab: (typeof TABS)[0]) {
    setActiveTab(tab.id);
    setPage(1);
    fetchProducts({ listType: tab.listType, keyword: null, isAMSOffer: tab.isAMSOffer, page: 1, catId: selectedCat });
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const tab = TABS.find((t) => t.id === activeTab)!;
    fetchProducts({ listType: tab.listType, keyword: searchTerm.trim() || null, isAMSOffer: tab.isAMSOffer, page: 1, catId: selectedCat });
  }

  function handleCatChange(catId: number | null) {
    setSelectedCat(catId);
    const tab = TABS.find((t) => t.id === activeTab)!;
    fetchProducts({ listType: tab.listType, keyword: searchTerm.trim() || null, isAMSOffer: tab.isAMSOffer, page: 1, catId });
  }

  function handleLoadMore() {
    if (lastSearchParams) fetchProducts({ ...lastSearchParams, page: page + 1, catId: selectedCat });
  }

  const filteredProducts = products.filter((p) => p.commission >= minCommission);

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShoppingBag size={16} className="text-blue-600" />
          <h2 className="text-base font-semibold text-slate-900">Shopee Discovery</h2>
          <span className="text-xs text-slate-500">({filteredProducts.length} itens)</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabClick(tab)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                activeTab === tab.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-[#e1e1e1] bg-white text-slate-600 hover:bg-[#f7f7f7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr,180px,170px] gap-2">
          <form onSubmit={handleSearch} className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar termo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-20 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            />
            <button type="submit" className="absolute right-1.5 top-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              Buscar
            </button>
          </form>

          <select
            value={selectedCat || ''}
            onChange={(e) => handleCatChange(e.target.value ? Number(e.target.value) : null)}
            className="h-10 rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
          >
            <option value="">Todas categorias</option>
            {categories.map((cat) => (
              <option key={cat.categoryId} value={cat.categoryId}>
                {cat.categoryName}
              </option>
            ))}
          </select>

          <select
            value={minCommission}
            onChange={(e) => setMinCommission(Number(e.target.value))}
            className="h-10 rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
          >
            <option value="0">Qualquer comissão</option>
            <option value="20">+20%</option>
            <option value="50">+50%</option>
          </select>
        </div>
      </div>

      {errorMsg && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{errorMsg}</div>}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <AnimatePresence mode="popLayout">
          {filteredProducts.map((product, idx) => (
            <motion.div
              key={`${product.productLink}-${idx}`}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="ui-card overflow-hidden"
            >
              <div className="aspect-square bg-[#f3f3f3] border-b border-[#efefef]">
                <img src={product.imageUrl} alt="" className="w-full h-full object-cover" />
              </div>
              <div className="p-3 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 line-clamp-2 min-h-[2.25rem]">{product.offerName}</h3>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-blue-600 font-semibold">
                    R$ {parseFloat(product.price).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                    {product.commissionDisplay}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => onImport?.(product)} className="ui-btn-primary flex-1 px-3 py-2 text-xs hover:bg-slate-800">
                    Importar
                  </button>
                  <a
                    href={product.offerLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 w-8 rounded-md border border-[#e1e1e1] bg-[#f7f7f7] flex items-center justify-center text-slate-500 hover:bg-[#efefef]"
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {filteredProducts.length >= 48 && !loading && (
        <div className="flex justify-center">
          <button onClick={handleLoadMore} className="ui-btn-secondary px-4 py-2 text-sm">
            Carregar página {page + 1}
          </button>
        </div>
      )}

      {loading && (
        <div className="py-16 flex justify-center">
          <Loader2 className="animate-spin text-blue-600" size={28} />
        </div>
      )}
    </div>
  );
}
