import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import {
  Edit2,
  Link as LinkIcon,
  Loader2,
  Plus,
  Save,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface ProductsTabProps {
  importData?: any;
  onImportHandled?: () => void;
}

type ImportBucket = 'shopee' | 'magalu' | 'amazon' | 'awin';

const REQUEST_TIMEOUT_MS = 15000;
const IMPORT_BOARD_LIMIT = 120;
const IMPORT_BOARD_COLUMNS: Array<{
  key: ImportBucket;
  title: string;
  subtitle: string;
  accent: string;
}> = [
  {
    key: 'shopee',
    title: 'Shopee',
    subtitle: 'API oficial',
    accent: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  {
    key: 'magalu',
    title: 'Magalu',
    subtitle: 'Magazine Você',
    accent: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  {
    key: 'amazon',
    title: 'Amazon',
    subtitle: 'Scraping controlado',
    accent: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  {
    key: 'awin',
    title: 'Lojas do AWIN',
    subtitle: 'C&A, Sam\'s Club e outras',
    accent: 'border-violet-200 bg-violet-50 text-violet-700',
  },
];

async function queryWithTimeout<T>(promise: Promise<T>, ms: number, message: string) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(message));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function getAdminAuthHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const compressImage = (file: File): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1600;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas indisponivel'));

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao comprimir imagem'))),
          'image/webp',
          0.84
        );
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });

function normalizePlatformKey(value?: string | null) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getImportBucket(product?: Partial<Product> | null): ImportBucket | null {
  const sourceNetwork = normalizePlatformKey(product?.source_network);
  const platform = normalizePlatformKey(product?.platform);

  if (sourceNetwork === 'awin') return 'awin';
  if (platform.includes('shopee')) return 'shopee';
  if (platform.includes('magalu') || platform.includes('magazine luiza') || platform.includes('magazinevoce')) return 'magalu';
  if (platform.includes('amazon')) return 'amazon';
  if (platform) return 'awin';
  return null;
}

function formatAwinName(product?: Partial<Product> | null) {
  const name = String(product?.name || '').trim();
  const store = String(product?.platform || '').trim();
  if (!name || !store) return name;

  const normalizedName = normalizePlatformKey(name);
  const normalizedStore = normalizePlatformKey(store);
  if (
    normalizedName === normalizedStore ||
    normalizedName.startsWith(`${normalizedStore} -`) ||
    normalizedName.startsWith(`${normalizedStore} `)
  ) {
    return name;
  }

  return `${store} - ${name}`;
}

function getProductDisplayName(product?: Partial<Product> | null) {
  return getImportBucket(product) === 'awin' ? formatAwinName(product) : String(product?.name || '');
}

function getProductSourceLabel(product?: Partial<Product> | null) {
  const bucket = getImportBucket(product);
  if (bucket === 'shopee') return 'Shopee';
  if (bucket === 'magalu') return 'Magalu';
  if (bucket === 'amazon') return 'Amazon';
  if (bucket === 'awin') {
    return `AWIN • ${String(product?.platform || 'Loja parceira')}`;
  }
  return String(product?.platform || '').trim() || 'Sem plataforma';
}

function formatProductMoment(value?: string | null) {
  if (!value) return 'Sem data';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sem data';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Fortaleza',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function ProductsTab({ importData, onImportHandled }: ProductsTabProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [boardProducts, setBoardProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [boardLoading, setBoardLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pageSize = 30;
  const requestRef = useRef<{ id: number }>({ id: 0 });

  useEffect(() => {
    fetchProducts();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    if (debouncedSearchTerm) {
      setBoardProducts([]);
      setBoardLoading(false);
      return;
    }
    fetchImportBoard();
  }, [debouncedSearchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (importData) {
      setEditingProduct({
        name: importData.offerName,
        price: parseFloat(importData.price),
        old_price: parseFloat(importData.old_price) || 0,
        image_url: importData.imageUrl,
        affiliate_url: importData.productLink,
        product_link: importData.productLink,
        platform: 'shopee',
        description: '',
        bullet_points: [],
      });
      setIsModalOpen(true);
      onImportHandled?.();
    }
  }, [importData, onImportHandled]);

  async function fetchProducts() {
    const id = requestRef.current.id + 1;
    requestRef.current = { id };

    setLoading(true);
    setErrorMessage(null);
    try {
      const cleanSearch = debouncedSearchTerm;
      const headers = await getAdminAuthHeaders();
      const response = await queryWithTimeout(
        fetch(`/api/admin-products?page=${currentPage}&limit=${pageSize}&search=${encodeURIComponent(cleanSearch)}`, {
          headers,
        }),
        REQUEST_TIMEOUT_MS,
        'A consulta de produtos demorou demais.',
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Erro ao carregar produtos.');

      if (requestRef.current.id !== id) return;
      const data = Array.isArray(payload?.data) ? payload.data : [];
      setProducts(data);
      setTotalCount(Number(payload?.total) || 0);
    } catch (err: any) {
      if (requestRef.current.id !== id) return;
      const authError = String(err?.message || '').toLowerCase();
      if (authError.includes('jwt') || authError.includes('token') || authError.includes('auth')) {
        await supabase.auth.signOut().catch(() => null);
        window.location.href = '/admin';
        return;
      }
      console.error(err);
      setErrorMessage(err?.message || 'Erro ao carregar produtos.');
      setProducts([]);
      setTotalCount(0);
    } finally {
      if (requestRef.current.id === id) {
        setLoading(false);
      }
    }
  }

  async function fetchImportBoard() {
    setBoardLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const response = await queryWithTimeout(
        fetch(`/api/admin-products?page=1&limit=${IMPORT_BOARD_LIMIT}&search=`, {
          headers,
        }),
        REQUEST_TIMEOUT_MS,
        'A consulta do mural de importações demorou demais.',
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Erro ao carregar mural de importações.');

      const data = Array.isArray(payload?.data) ? payload.data : [];
      setBoardProducts(data);
    } catch (error) {
      console.error(error);
      setBoardProducts([]);
    } finally {
      setBoardLoading(false);
    }
  }

  async function openProductEditor(product: Product) {
    try {
      const needsHydration =
        !product.description ||
        !Array.isArray(product.bullet_points) ||
        typeof product.product_link === 'undefined';

      if (!needsHydration) {
        setEditingProduct({ ...product, whatsapp_notify: true as any, telegram_notify: true as any });
        setIsModalOpen(true);
        return;
      }

      const response: any = await queryWithTimeout(
        supabase.from('products').select('*').eq('id', product.id).single(),
        REQUEST_TIMEOUT_MS,
        'A consulta do produto demorou demais.',
      );

      const { data, error } = response;
      if (error) throw error;

      setEditingProduct({ ...data, whatsapp_notify: true as any, telegram_notify: true as any });
      setIsModalOpen(true);
    } catch (err: any) {
      alert('Erro ao carregar produto: ' + (err?.message || 'Falha desconhecida'));
    }
  }

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  async function processFile(file: File) {
    setUploading(true);
    try {
      const compressedBlob = await compressImage(file);
      const uploadFile = new File([compressedBlob], `${file.name.replace(/\.[^.]+$/, '') || 'product'}.webp`, {
        type: 'image/webp',
      });
      const body = new FormData();
      body.append('file', uploadFile);
      body.append('folder', 'products');

      const response = await fetch('/api/upload-image', {
        method: 'POST',
        body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Falha no upload');

      setEditingProduct({ ...editingProduct, image_url: result.url });
    } catch (err: any) {
      alert('Erro no upload: ' + err.message);
    } finally {
      setUploading(false);
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) processFile(e.target.files[0]);
  };

  const generateSlug = (name: string) =>
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/--+/g, '-')
      .trim();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;

    setLoading(true);
    try {
      const slug = editingProduct.slug || generateSlug(editingProduct.name || '');
      const shortUrl = `${window.location.origin}/${slug}`;

      const bullet_points = Array.isArray(editingProduct.bullet_points)
        ? editingProduct.bullet_points
        : ((editingProduct.bullet_points as unknown as string) || '').split('\n').filter((p) => p.trim());

      const productData: any = {
        name: editingProduct.name,
        slug,
        short_url: shortUrl,
        image_url: editingProduct.image_url,
        price: editingProduct.price,
        old_price: editingProduct.old_price || 0,
        description: editingProduct.description,
        bullet_points,
        affiliate_url: editingProduct.affiliate_url,
        product_link: editingProduct.product_link || null,
        platform: editingProduct.platform,
        category: editingProduct.category || 'Eletrônicos',
        coupon_code: editingProduct.coupon_code || null,
      };

      const response = await fetch('/api/save-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productData,
          id: editingProduct.id,
          whatsapp_notify: (editingProduct as any).whatsapp_notify,
          telegram_notify: (editingProduct as any).telegram_notify,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Erro ao salvar via API.');

      if (result.whatsapp && !result.whatsapp.ok) {
        alert('Produto salvo, mas houve erro no WhatsApp: ' + (result.whatsapp.data?.message || result.whatsapp.error || 'verifique a API'));
      }

      setIsModalOpen(false);
      setEditingProduct(null);
      setCurrentPage(1);
      await fetchProducts();
      await fetchImportBoard();
    } catch (err: any) {
      alert('Erro ao salvar produto: ' + (err.message || 'Erro desconhecido'));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      await fetch('/api/invalidate-products-cache', { method: 'POST' }).catch(() => {});
      await fetchProducts();
      await fetchImportBoard();
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const filteredProducts = products;
  const boardColumns = useMemo(() => {
    const grouped: Record<ImportBucket, Product[]> = {
      shopee: [],
      magalu: [],
      amazon: [],
      awin: [],
    };

    for (const product of boardProducts) {
      const bucket = getImportBucket(product);
      if (!bucket) continue;
      grouped[bucket].push(product);
    }

    return grouped;
  }, [boardProducts]);

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:w-96">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Buscar produtos..."
            className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
          />
        </div>

        <button
          onClick={() => {
            setEditingProduct({
              platform: 'shopee',
              category: 'Eletrônicos',
              bullet_points: [],
              whatsapp_notify: true as any,
              telegram_notify: true as any,
            });
            setIsModalOpen(true);
          }}
          className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800"
        >
          <Plus size={16} /> Novo produto
        </button>
      </div>

      {!debouncedSearchTerm && (
        <div className="ui-card p-4 md:p-5">
          <div className="flex flex-col gap-2 border-b border-[#efefef] pb-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Mural de importações</div>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">Produtos recentes separados por bot minerador</h2>
              <p className="mt-1 text-sm text-slate-500">
                AWIN aparece consolidada em uma coluna única, mas com o nome do produto prefixado pela loja.
              </p>
            </div>
            <div className="text-xs text-slate-500">
              {boardLoading ? 'Atualizando mural...' : `Base recente com até ${boardProducts.length} produtos`}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-4">
            {IMPORT_BOARD_COLUMNS.map((column) => {
              const columnProducts = boardColumns[column.key] || [];
              return (
                <div key={column.key} className="rounded-2xl border border-[#ececec] bg-[#fafafa]">
                  <div className="flex items-center justify-between gap-3 border-b border-[#ececec] px-4 py-3">
                    <div>
                      <div className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] ${column.accent}`}>
                        {column.title}
                      </div>
                      <div className="mt-2 text-xs text-slate-500">{column.subtitle}</div>
                    </div>
                    <div className="rounded-xl border border-[#e6e6e6] bg-white px-3 py-2 text-right">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">No mural</div>
                      <div className="text-sm font-semibold text-slate-900">{columnProducts.length}</div>
                    </div>
                  </div>

                  <div className="max-h-[780px] overflow-y-auto p-3">
                    {boardLoading && columnProducts.length === 0 ? (
                      <div className="flex items-center justify-center py-10 text-slate-500">
                        <Loader2 className="animate-spin" size={18} />
                      </div>
                    ) : columnProducts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#dddddd] bg-white px-4 py-6 text-center text-xs text-slate-500">
                        Nada recente por aqui ainda.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {columnProducts.slice(0, 16).map((product) => (
                          <button
                            key={`${column.key}-${product.id}`}
                            type="button"
                            onClick={() => openProductEditor(product)}
                            className="w-full rounded-xl border border-[#ececec] bg-white p-3 text-left transition hover:border-slate-300 hover:bg-[#fcfcfc]"
                          >
                            <div className="flex items-start gap-3">
                              <img
                                src={product.image_url}
                                className="h-14 w-14 rounded-lg border border-[#ececec] object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="line-clamp-2 text-sm font-semibold text-slate-900">
                                  {getProductDisplayName(product)}
                                </div>
                                <div className="mt-1 text-[11px] font-medium text-slate-500">
                                  {getProductSourceLabel(product)}
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                  <span className="inline-flex rounded-md border border-[#dce8ff] bg-[#eff5ff] px-2 py-1 text-[10px] font-semibold text-blue-700">
                                    {product.category || 'Geral'}
                                  </span>
                                  <span className="text-sm font-semibold text-slate-900">
                                    R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </span>
                                </div>
                                <div className="mt-2 text-[11px] text-slate-400">
                                  Importado em {formatProductMoment(product.created_at)}
                                </div>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="ui-card overflow-hidden">
        {errorMessage && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
            <span>{errorMessage}</span>
            <button onClick={fetchProducts} className="ui-btn-secondary px-2 py-1 text-[11px]">
              Tentar novamente
            </button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead>
              <tr className="border-b border-[#efefef] bg-[#fafafa]">
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Produto</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Categoria</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Preço</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-center">Status</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {filteredProducts.map((product) => (
                <tr key={product.id} className="hover:bg-[#fafafa]">
                  <td
                    className="px-5 py-4 cursor-pointer"
                    onClick={() => openProductEditor(product)}
                  >
                    <div className="flex items-center gap-3">
                      <img src={product.image_url} className="h-11 w-11 rounded-md border border-[#ececec] object-cover" />
                      <div>
                        <div className="text-sm font-semibold text-slate-900 line-clamp-1">{getProductDisplayName(product)}</div>
                        <div className="text-[11px] text-slate-500">{getProductSourceLabel(product)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="inline-flex rounded-md border border-[#dce8ff] bg-[#eff5ff] px-2 py-1 text-[10px] font-semibold text-blue-700">
                      {product.category || 'Geral'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="text-sm font-semibold text-slate-900">
                      R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[11px] text-slate-400 line-through">
                      R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                      Ativo
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openProductEditor(product)}
                        className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]"
                      >
                        <Edit2 size={14} className="mx-auto" />
                      </button>
                      <button
                        onClick={() => handleDelete(product.id)}
                        className="h-8 w-8 rounded-md border border-[#f2d4d4] text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={14} className="mx-auto" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#efefef] px-5 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-500">
            Mostrando {filteredProducts.length} de {totalCount} produtos
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage <= 1 || loading}
              className="ui-btn-secondary px-3 py-1.5 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Anterior
            </button>
            <span className="text-xs text-slate-600">
              Página {currentPage} de {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages || loading}
              className="ui-btn-secondary px-3 py-1.5 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Próxima
            </button>
          </div>
        </div>
        {loading && !isModalOpen && (
          <div className="py-24 flex justify-center">
            <Loader2 className="animate-spin text-blue-600" size={28} />
          </div>
        )}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/35"
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto ui-card"
            >
              <div className="flex items-center justify-between border-b border-[#efefef] px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {editingProduct?.id ? 'Editar produto' : 'Novo produto'}
                  </h2>
                  <p className="text-[11px] text-slate-500">Cadastro e publicação de oferta</p>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                  <X size={14} className="mx-auto" />
                </button>
              </div>

              <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5">
                <div className="space-y-5">
                  <div>
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Imagem
                    </label>
                    <div
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      className={`relative aspect-video rounded-lg border-2 border-dashed transition-colors flex items-center justify-center overflow-hidden ${
                        dragActive ? 'border-blue-400 bg-blue-50' : 'border-[#dfdfdf] bg-[#f7f7f7]'
                      } ${editingProduct?.image_url ? 'border-[#ececec] bg-[#f3f3f3]' : ''}`}
                    >
                      {editingProduct?.image_url ? (
                        <>
                          <img src={editingProduct.image_url} className="h-full w-full object-contain p-2" />
                          <button
                            type="button"
                            onClick={() => setEditingProduct({ ...editingProduct, image_url: '' })}
                            className="absolute right-3 top-3 h-8 w-8 rounded-md border border-[#f2d4d4] bg-white text-red-600"
                          >
                            <Trash2 size={14} className="mx-auto" />
                          </button>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center gap-2 text-slate-500">
                          {uploading ? (
                            <Loader2 className="animate-spin text-blue-600" size={24} />
                          ) : (
                            <div className="h-10 w-10 rounded-md border border-[#e7e7e7] bg-white flex items-center justify-center">
                              <Upload size={16} />
                            </div>
                          )}
                          <span className="text-xs font-semibold">Arraste ou clique para enviar</span>
                          <input type="file" className="hidden" onChange={handleImageUpload} accept="image/*" />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Título</label>
                    <div className="relative">
                      <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        required
                        type="text"
                        value={editingProduct?.name || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Preço</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={editingProduct?.price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) })}
                        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Preço antigo</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editingProduct?.old_price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, old_price: parseFloat(e.target.value) })}
                        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Link afiliado</label>
                    <div className="relative">
                      <LinkIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        required
                        type="url"
                        value={editingProduct?.affiliate_url || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, affiliate_url: e.target.value })}
                        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Plataforma</label>
                    <select
                      value={editingProduct?.platform || 'shopee'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, platform: e.target.value })}
                      className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    >
                      <option value="shopee">Shopee</option>
                      <option value="amazon">Amazon</option>
                      <option value="aliexpress">AliExpress</option>
                      <option value="mercadolivre">Mercado Livre</option>
                      <option value="magalu">Magalu</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categoria</label>
                    <select
                      value={editingProduct?.category || 'Eletrônicos'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    >
                      <option value="Eletrônicos">Eletrônicos</option>
                      <option value="Casa e Decoração">Casa e Decoração</option>
                      <option value="Moda e Acessórios">Moda e Acessórios</option>
                      <option value="Beleza e Saúde">Beleza e Saúde</option>
                      <option value="Brinquedos e Hobbies">Brinquedos e Hobbies</option>
                      <option value="Esportes e Lazer">Esportes e Lazer</option>
                      <option value="Automotivo">Automotivo</option>
                      <option value="Bebês">Bebês</option>
                      <option value="Alimentos e Bebidas">Alimentos e Bebidas</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Cupom (opcional)</label>
                    <input
                      type="text"
                      value={editingProduct?.coupon_code || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, coupon_code: e.target.value.toUpperCase() })}
                      className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm uppercase outline-none focus:border-[#d0d0d0] focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="ui-card-muted px-3 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-semibold text-slate-700">WhatsApp</span>
                      <input
                        type="checkbox"
                        checked={(editingProduct as any)?.whatsapp_notify || false}
                        onChange={(e) => setEditingProduct({ ...editingProduct, whatsapp_notify: e.target.checked as any })}
                      />
                    </label>
                    <label className="ui-card-muted px-3 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-semibold text-slate-700">Telegram</span>
                      <input
                        type="checkbox"
                        checked={(editingProduct as any)?.telegram_notify || false}
                        onChange={(e) => setEditingProduct({ ...editingProduct, telegram_notify: e.target.checked as any })}
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Destaques</label>
                    <textarea
                      rows={3}
                      value={
                        Array.isArray(editingProduct?.bullet_points)
                          ? editingProduct?.bullet_points.join('\n')
                          : ((editingProduct?.bullet_points as unknown as string) || '')
                      }
                      onChange={(e) => setEditingProduct({ ...editingProduct, bullet_points: e.target.value as any })}
                      className="w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 py-2 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Descrição</label>
                    <textarea
                      rows={3}
                      value={editingProduct?.description || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                      className="w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 py-2 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    />
                  </div>

                  <button disabled={loading} className="ui-btn-primary w-full px-4 py-3 text-sm hover:bg-slate-800">
                    {loading ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                    Confirmar postagem
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
