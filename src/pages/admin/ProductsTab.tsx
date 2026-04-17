
import React, { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import Fuse from 'fuse.js';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  getSortedRowModel,
  SortingState,
  getFilteredRowModel,
} from '@tanstack/react-table';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as ReTooltip, ResponsiveContainer,
  Cell
} from 'recharts';
import {
  Search, Plus, Edit2, Trash2, ShoppingBag, 
  MousePointer2, Activity, Filter, Star,
  ChevronLeft, ChevronRight, Loader2, Zap, Award, BarChart3,
  ExternalLink, Info, Link as LinkIcon, Tag, X
} from 'lucide-react';
import { Product } from '@/src/types';
import { AnimatePresence, motion } from 'motion/react';
import { fetchAdminApi } from '@/src/lib/api';

const fetcher = async (url: string) => {
  const sessionStr = localStorage.getItem('cf-worker-auth');
  const session = sessionStr ? JSON.parse(sessionStr) : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  
  const res = await fetch(url, { headers });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload.error || 'API Error');
  return payload;
};

export function ProductsTab({ importData, onImportHandled }: { importData?: any, onImportHandled?: () => void }) {
  const [page, setPage] = useState(1);
  const [cursor, setCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState({
    platform: '',
    minScore: 0,
    isTrending: false,
    minPrice: 0,
    maxPrice: 0
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchTerm(searchTerm.trim()), 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (importData) {
      setEditingProduct({
        name: importData.offerName || '',
        price: parseFloat(importData.price) || 0,
        old_price: parseFloat(importData.old_price) || 0,
        image_url: importData.imageUrl || '',
        affiliate_url: importData.offerLink || importData.productLink || '',
        product_link: importData.productLink || importData.offerLink || '',
        platform: 'shopee',
        category: 'Geral',
        whatsapp_notify: true,
        telegram_notify: true,
      });
      setIsModalOpen(true);
      onImportHandled?.();
    }
  }, [importData, onImportHandled]);

  const query = new URLSearchParams({
    limit: '30',
    search: debouncedSearchTerm,
    platform: filters.platform,
    trending: String(filters.isTrending),
    min_score: String(filters.minScore),
    min_price: String(filters.minPrice),
    max_price: String(filters.maxPrice || ''),
    ...(cursor ? { cursor } : {})
  }).toString();

  const { data, error, mutate, isValidating } = useSWR(
    `/api/admin-products?${query}`, 
    fetcher, 
    {
      refreshInterval: 20000,
      keepPreviousData: true,
      revalidateOnFocus: false
    }
  );

  const products = Array.isArray(data?.data) ? data.data : [];
  const totalCount = data?.total || 0;
  useEffect(() => {
    const incomingNextCursor = typeof data?.next_cursor === 'string' && data.next_cursor.trim() ? data.next_cursor : null;
    setNextCursor(incomingNextCursor);
  }, [data?.next_cursor]);

  useEffect(() => {
    setPage(1);
    setCursor(null);
    setCursorStack([]);
    setNextCursor(null);
  }, [debouncedSearchTerm, filters.platform, filters.isTrending, filters.minScore, filters.minPrice, filters.maxPrice]);

  const summaryData = data?.summary || { total: 0, with_clicks: 0, avg_ctr: 0, trending: 0 };

  // Fuse.js for Client-side Search
  const fuse = useMemo(() => new Fuse(products, {
    keys: ['name', 'platform', 'category'],
    threshold: 0.3
  }), [products]);

  const displayProducts = useMemo(() => {
    if (!debouncedSearchTerm || String(data?.source || '').startsWith('d1-smart-query')) return products;
    return fuse.search(debouncedSearchTerm).map(r => r.item);
  }, [debouncedSearchTerm, products, fuse, data]);


  // Table Config
  const columns = useMemo(() => [
    {
      accessorKey: 'name',
      header: 'Produto',
      cell: ({ row }: any) => (
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 shrink-0">
             <img src={row.original.image_url} className="h-full w-full object-cover rounded-lg border border-slate-100 shadow-sm" />
             {row.original.trend_score >= 2 && (
               <div className="absolute -top-1 -right-1 bg-amber-500 text-white rounded-full p-0.5 animate-pulse">
                  <Zap size={10} />
               </div>
             )}
          </div>
          <div className="min-w-0">
             <div className="text-xs font-bold text-slate-800 truncate max-w-[200px]">{row.original.name}</div>
             <div className="flex gap-1 mt-1">
                {row.original.score >= 50 && <span className="bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">🔥 Hot</span>}
                {row.original.trend_score >= 2 && <span className="bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">🚀 Trend</span>}
                {row.original.ctr > 0.05 && <span className="bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">💰 Alto CTR</span>}
             </div>
          </div>
        </div>
      )
    },
    {
      accessorKey: 'platform',
      header: 'Origem',
      cell: ({ getValue }: any) => <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{getValue()}</span>
    },
    {
      accessorKey: 'price',
      header: 'Preço',
      cell: ({ getValue }: any) => <span className="text-xs font-bold text-slate-900">R$ {getValue()?.toLocaleString('pt-BR')}</span>
    },
    {
      accessorKey: 'clicks',
      header: 'Clicks',
      cell: ({ row }: any) => (
        <div className="text-center">
           <div className="text-xs font-black text-slate-700">{row.original.clicks || 0}</div>
           <div className="text-[9px] text-slate-400">interações</div>
        </div>
      )
    },
    {
      accessorKey: 'ctr',
      header: 'CTR',
      cell: ({ getValue }: any) => (
        <div className={`text-xs font-black ${(getValue() || 0) > 0.05 ? 'text-emerald-500' : 'text-slate-400'}`}>
          {((getValue() || 0) * 100).toFixed(2)}%
        </div>
      )
    },
    {
      accessorKey: 'score',
      header: 'Score',
      cell: ({ getValue }: any) => (
        <div className="flex items-center gap-2">
           <div className="flex-1 h-1.5 w-12 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: `${Math.min(100, getValue() || 0)}%` }} />
           </div>
           <span className="text-[10px] font-black text-slate-600">{Math.round(getValue() || 0)}</span>
        </div>
      )
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }: any) => (
        <div className="flex justify-end gap-1">
          <button onClick={() => { setEditingProduct(row.original); setIsModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Edit2 size={14} /></button>
          <button className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"><Star size={14} /></button>
          <button onClick={() => handleDelete(row.original.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={14} /></button>
        </div>
      )
    }
  ], []);

  const table = useReactTable({
    data: displayProducts,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const chartData = useMemo(() => {
    return products
      .filter((p: any) => p.clicks > 0)
      .sort((a: any, b: any) => b.clicks - a.clicks)
      .slice(0, 5)
      .map((p: any) => ({ name: (p.name || 'Sem nome').slice(0, 10) + '...', clicks: p.clicks }));
  }, [products]);

  async function handleDelete(id: string) {
    if (!confirm('Excluir este produto?')) return;
    try {
      await fetchAdminApi('/delete-product', { method: 'POST', body: JSON.stringify({ id }) });
      mutate();
    } catch (err) { alert('Erro ao deletar'); }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchAdminApi('/save-product', { method: 'POST', body: JSON.stringify({ productData: editingProduct, id: editingProduct.id }) });
      setIsModalOpen(false);
      mutate();
    } catch (err) { alert('Erro ao salvar'); } finally { setSaving(false); }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-10">
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiItem title="Total Catálogo" value={summaryData.total} icon={<ShoppingBag className="text-blue-500" />} />
        <KpiItem title="Engajados" value={summaryData.with_clicks} icon={<MousePointer2 className="text-emerald-500" />} subtitle="Produtos c/ clique" />
        <KpiItem title="CTR Médio" value={`${(summaryData.avg_ctr * 100).toFixed(2)}%`} icon={<Activity className="text-purple-500" />} />
        <KpiItem title="Bombando (Trending)" value={summaryData.trending} icon={<Zap className="text-amber-500" />} subtitle="Score > 2.0" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
           <h3 className="text-sm font-bold text-slate-800 mb-6 flex items-center gap-2 uppercase tracking-tight">
              <BarChart3 size={16} className="text-blue-600" />
              TOP PERFORMANCE (CLIQUES)
           </h3>
           <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                   <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10}} />
                   <YAxis hide />
                   <ReTooltip cursor={{fill: '#f8fafc'}} contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}} />
                   <Bar dataKey="clicks" radius={[4, 4, 0, 0]}>
                     {chartData.map((_, i) => (
                       <Cell key={`cell-${i}`} fill={['#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#D946EF'][i % 5]} />
                     ))}
                   </Bar>
                </BarChart>
              </ResponsiveContainer>
           </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4">
           <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 uppercase tracking-tight">
              <Filter size={16} className="text-emerald-600" />
              FILTROS INTELIGENTES
           </h3>
           <div className="space-y-3">
              <FilterBtn active={filters.isTrending} onClick={() => setFilters(f => ({...f, isTrending: !f.isTrending}))} label="Apenas Trending" icon={<Zap size={14} />} />
              <FilterBtn active={filters.minScore > 0} onClick={() => setFilters(f => ({...f, minScore: f.minScore > 0 ? 0 : 50}))} label="High Score (>50)" icon={<Award size={14} />} />
              <div className="pt-2">
                 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Plataforma</label>
                 <select 
                    value={filters.platform} 
                    onChange={e => setFilters(f => ({...f, platform: e.target.value}))}
                    className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs font-bold outline-none"
                 >
                    <option value="">Todas</option>
                    <option value="shopee">Shopee</option>
                    <option value="magalu">Magalu</option>
                    <option value="amazon">Amazon</option>
                    <option value="awin">AWIN</option>
                 </select>
              </div>
           </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-50 flex flex-wrap items-center justify-between gap-4 bg-slate-50/30">
           <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input 
                type="text" 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Busca fuzzy no catálogo..." 
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm font-medium"
              />
           </div>
           <div className="flex items-center gap-2">
              <button 
                onClick={() => { setEditingProduct({ name: '', price: 0, platform: 'shopee', category: 'Geral' }); setIsModalOpen(true); }}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all text-xs font-black shadow-sm shadow-blue-200"
              >
                <Plus size={16} /> NOVO PRODUTO
              </button>
              {isValidating && <Loader2 className="animate-spin text-blue-500" size={16} />}
           </div>
        </div>

        <div className="overflow-x-auto">
           <table className="w-full text-left">
              <thead>
                {table.getHeaderGroups().map(headerGroup => (
                  <tr key={headerGroup.id} className="border-b border-slate-50 bg-slate-50/10">
                    {headerGroup.headers.map(header => (
                      <th key={header.id} className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest select-none cursor-pointer hover:text-slate-600 transition-colors" onClick={header.column.getToggleSortingHandler()}>
                         <div className="flex items-center gap-2">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {{ asc: '↑', desc: '↓' }[header.column.getIsSorted() as string] ?? null}
                         </div>
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-50">
                {table.getRowModel().rows.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50/50 transition-colors group">
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className="px-6 py-4">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {(!products.length && !isValidating) && (
                  <tr>
                    <td colSpan={10} className="py-20 text-center text-slate-400 text-xs italic">
                       Nenhum produto encontrado com os filtros atuais.
                    </td>
                  </tr>
                )}
              </tbody>
           </table>
        </div>

        <div className="px-6 py-4 border-t border-slate-50 flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-widest">
           <span>Total: {totalCount} itens</span>
           <div className="flex items-center gap-4">
              <button
                disabled={page === 1}
                onClick={() => {
                  setCursorStack((prev) => {
                    const next = [...prev];
                    const previousCursor = next.pop() ?? null;
                    setCursor(previousCursor);
                    setPage((p) => Math.max(1, p - 1));
                    return next;
                  });
                }}
                className="p-2 hover:bg-slate-50 rounded-lg disabled:opacity-30"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-slate-900 bg-slate-50 px-3 py-1 rounded-md">Página {page}</span>
              <button
                disabled={!nextCursor}
                onClick={() => {
                  if (!nextCursor) return;
                  setCursorStack((prev) => [...prev, cursor]);
                  setCursor(nextCursor);
                  setPage((p) => p + 1);
                }}
                className="p-2 hover:bg-slate-50 rounded-lg disabled:opacity-30"
              >
                <ChevronRight size={16} />
              </button>
           </div>
        </div>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden overflow-y-auto max-h-[90vh]">
               <div className="px-8 py-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
                  <h3 className="font-black text-slate-800 uppercase tracking-tight flex items-center gap-3">
                     <Edit2 size={18} className="text-blue-600" />
                     {editingProduct?.id ? 'Editar Produto' : 'Cadastrar Produto'}
                  </h3>
                  <button onClick={() => setIsModalOpen(false)} className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center transition-colors text-slate-400"><X size={18} /></button>
               </div>
               <form onSubmit={handleSave} className="p-8 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nome do Produto</label>
                       <input required value={editingProduct?.name} onChange={e => setEditingProduct({...editingProduct, name: e.target.value})} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 outline-none" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Preço Final (R$)</label>
                       <input type="number" step="0.01" required value={editingProduct?.price} onChange={e => setEditingProduct({...editingProduct, price: parseFloat(e.target.value)})} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 outline-none" />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Link de Afiliado</label>
                     <div className="relative">
                        <LinkIcon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input required value={editingProduct?.affiliate_url} onChange={e => setEditingProduct({...editingProduct, affiliate_url: e.target.value})} className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none" />
                     </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Categoria</label>
                       <input value={editingProduct?.category} onChange={e => setEditingProduct({...editingProduct, category: e.target.value})} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Código Cupom (Opcional)</label>
                       <div className="relative">
                          <Tag size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input value={editingProduct?.coupon_code || ''} onChange={e => setEditingProduct({...editingProduct, coupon_code: e.target.value})} className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none" />
                       </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">URL da Imagem</label>
                    <input required value={editingProduct?.image_url} onChange={e => setEditingProduct({...editingProduct, image_url: e.target.value})} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none" />
                  </div>

                  <div className="flex gap-4 pt-6">
                    <button type="submit" disabled={saving} className="flex-1 bg-blue-600 text-white font-black text-xs py-4 rounded-2xl hover:bg-blue-700 disabled:opacity-50 transition-all flex justify-center items-center gap-3 shadow-lg shadow-blue-500/20 tracking-widest">
                       {saving ? <Loader2 className="animate-spin" /> : <Zap size={18} />} SALVAR PRODUTO
                    </button>
                    <button type="button" onClick={() => setIsModalOpen(false)} className="px-8 py-4 bg-slate-100 text-slate-600 font-black text-xs rounded-2xl hover:bg-slate-200 transition-all tracking-widest uppercase">CANCELAR</button>
                  </div>
               </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}

function KpiItem({ title, value, icon, subtitle }: any) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all group overflow-hidden relative">
      <div className="absolute -right-2 -top-2 opacity-5 scale-150 group-hover:scale-[2] transition-transform duration-700">{icon}</div>
      <div className="flex items-center gap-3 mb-3">
         <div className="p-2 bg-slate-50 rounded-xl group-hover:bg-blue-50 transition-colors">{icon}</div>
         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title}</span>
      </div>
      <div className="text-2xl font-black text-slate-900">{value}</div>
      {subtitle && <div className="text-[10px] text-slate-400 font-medium mt-1">{subtitle}</div>}
    </div>
  );
}

function FilterBtn({ active, onClick, label, icon }: any) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-bold transition-all border ${
        active ? 'bg-emerald-50 text-emerald-600 border-emerald-100 shadow-sm' : 'bg-white text-slate-500 border-slate-100 hover:bg-slate-50'
      }`}
    >
      {icon} {label}
    </button>
  );
}

