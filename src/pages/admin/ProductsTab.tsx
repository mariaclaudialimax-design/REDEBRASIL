import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { 
  Plus, Edit2, Trash2, ExternalLink, 
  Save, X, Loader2, Image as ImageIcon, Link as LinkIcon, Tag, Upload, Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ProductsTabProps {
  importData?: any;
  onImportHandled?: () => void;
}

export function ProductsTab({ importData, onImportHandled }: ProductsTabProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  // Handle auto-import from Shopee Discovery
  useEffect(() => {
    if (importData) {
      setEditingProduct({
        name: importData.offerName,
        price: parseFloat(importData.price),
        old_price: parseFloat(importData.old_price) || 0,
        image_url: importData.imageUrl,
        affiliate_url: importData.productLink,  // Link CRU — redirect gera afiliado+subIds na hora
        product_link: importData.productLink,
        platform: 'shopee',
        description: '',
        bullet_points: []
      });
      setIsModalOpen(true);
      onImportHandled?.();
    }
  }, [importData, onImportHandled]);

  async function fetchProducts() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setProducts(data);
    } catch (err: any) {
      console.error('Fetch products error:', err);
      alert('Erro ao carregar produtos.');
    } finally {
      setLoading(false);
    }
  }

  const [dragActive, setDragActive] = useState(false);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processFile = async (file: File) => {
    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `products/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('images')
        .getPublicUrl(filePath);

      setEditingProduct({ ...editingProduct, image_url: publicUrl });
    } catch (err: any) {
      alert('Erro no upload: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/--+/g, '-')
      .trim();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    setLoading(true);
    try {
      const slug = editingProduct.slug || generateSlug(editingProduct.name || '');
      const shortUrl = `${window.location.origin}/${slug}`; // Using the root slug as shorturl too

      const bullet_points = Array.isArray(editingProduct.bullet_points) 
        ? editingProduct.bullet_points 
        : (editingProduct.bullet_points as unknown as string || '').split('\n').filter(p => p.trim());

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

      // Send to our proxy API
      const response = await fetch('/api/save-product', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          productData,
          id: editingProduct.id,
          whatsapp_notify: editingProduct.whatsapp_notify,
          telegram_notify: editingProduct.telegram_notify
        })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Erro ao salvar via API.');

      if (result.whatsapp && !result.whatsapp.ok) {
        console.error('WhatsApp Error:', result.whatsapp);
        alert('✨ Produto salvo, mas houve um erro no WhatsApp: ' + (result.whatsapp.data?.message || result.whatsapp.error || 'Verifique a instância da Evolution API'));
      }

      setIsModalOpen(false);
      setEditingProduct(null);
      await fetchProducts();
    } catch (err: any) {
      alert('Erro ao salvar produto: ' + (err.message || 'Erro desconhecido'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;
    
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      
      // Forces a cache refresh after deletion by calling our sync logic or clearing it
      // For now, next save will refresh all, or we could add a dedicated delete-product function
      await fetchProducts();
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message);
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 rounded-md shadow-sm border border-gray-100">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Buscar produtos..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-2.5 bg-gray-50 border border-transparent rounded-md text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
        <button
          onClick={() => {
            setEditingProduct({ 
              platform: 'shopee', 
              category: 'Eletrônicos',
              bullet_points: [], 
              whatsapp_notify: true, 
              telegram_notify: true 
            });
            setIsModalOpen(true);
          }}
          className="bg-primary text-white px-6 py-2.5 rounded-md font-bold flex items-center justify-center gap-2 hover:bg-black transition-all shadow-sm shadow-blue-100"
        >
          <Plus size={18} /> Novo Produto
        </button>
      </div>

      <div className="bg-white rounded-md border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200">
          <table className="w-full text-left min-w-[700px]">
          <thead>
            <tr className="bg-gray-50/50 border-b border-gray-100">
              <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-gray-400 uppercase ">Produto</th>
              <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-gray-400 uppercase ">Categoria</th>
              <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-gray-400 uppercase ">Preço</th>
              <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-gray-400 uppercase  text-center">Status</th>
              <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-gray-400 uppercase  text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filteredProducts.map((product) => (
              <tr key={product.id} className="hover:bg-gray-50/50 transition-all group">
                <td 
                  className="px-4 md:px-8 py-4 cursor-pointer"
                  onClick={() => {
                    setEditingProduct({ 
                      ...product, 
                      whatsapp_notify: true, 
                      telegram_notify: true 
                    });
                    setIsModalOpen(true);
                  }}
                >
                  <div className="flex items-center gap-4">
                    <img src={product.image_url} className="w-12 h-12 rounded-md object-cover border border-gray-100" />
                    <div>
                      <div className="text-sm font-bold text-gray-900 group-hover:text-primary transition-colors">{product.name}</div>
                      <div className="text-[10px] text-gray-400 font-medium truncate w-48 ">@{product.platform}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 md:px-8 py-4">
                   <div className="inline-flex px-2 py-0.5 bg-blue-50 text-blue-600 rounded-md text-[10px] font-bold border border-blue-100 whitespace-nowrap">
                      {product.category || 'Geral'}
                   </div>
                </td>
                <td className="px-4 md:px-8 py-4">
                  <div className="text-sm font-bold text-gray-900 whitespace-nowrap">R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                  <div className="text-[10px] text-gray-400 line-through whitespace-nowrap">R$ {product.old_price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                </td>
                <td className="px-4 md:px-8 py-4 text-center">
                   <div className="inline-flex px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[9px] font-bold uppercase  border border-emerald-100">
                      Ativo
                   </div>
                </td>
                <td className="px-4 md:px-8 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button 
                      onClick={() => {
                        setEditingProduct(product);
                        setIsModalOpen(true);
                      }}
                      className="p-2.5 bg-gray-50 text-gray-400 rounded-md hover:bg-slate-900 hover:text-white transition-all"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button 
                      onClick={() => handleDelete(product.id)}
                      className="p-2.5 bg-gray-50 text-gray-400 rounded-md hover:bg-red-500 hover:text-white transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {loading && !isModalOpen && <div className="p-40 flex items-center justify-center"><Loader2 className="animate-spin text-primary" size={40} /></div>}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-4xl bg-white rounded-md shadow-sm overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="bg-slate-900 p-6 md:p-8 text-white relative">
                 <h2 className="text-lg md:text-xl font-bold  uppercase ">
                   {editingProduct?.id ? 'Editar Promoção' : 'Postar Nova Promoção'}
                 </h2>
                 <p className="text-[9px] md:text-[10px] text-white/40 font-bold uppercase  mt-1">
                   Configurações da Central de Ofertas
                 </p>
                 <button onClick={() => setIsModalOpen(false)} className="absolute top-6 md:top-8 right-6 md:right-8 text-white/40 hover:text-white"><X size={20} /></button>
              </div>

              <form onSubmit={handleSave} className="p-4 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8">
                <div className="space-y-6">
                  <div>
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1 mb-2">Imagem de Capa</label>
                    <div 
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      className={`relative aspect-video rounded-md border-2 border-dashed transition-all flex flex-col items-center justify-center overflow-hidden
                        ${dragActive ? 'border-primary bg-primary/5' : 'border-gray-100 bg-gray-50'}
                        ${editingProduct?.image_url ? 'border-none' : ''}`}
                    >
                      {editingProduct?.image_url ? (
                        <>
                          <img src={editingProduct.image_url} className="w-full h-full object-contain object-center p-2" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center">
                             <button type="button" onClick={() => setEditingProduct({...editingProduct, image_url: ''})} className="bg-white text-red-500 p-2 rounded-full"><Trash2 size={20}/></button>
                          </div>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center gap-2">
                          {uploading ? <Loader2 className="animate-spin text-primary" size={32} /> : <div className="w-12 h-12 bg-white rounded-md flex items-center justify-center shadow-sm"><Upload className="text-gray-400" /></div>}
                          <span className="text-xs font-bold text-gray-400">Arraste ou clique para enviar</span>
                          <input type="file" className="hidden" onChange={handleImageUpload} accept="image/*" />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                       <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Título da Oferta</label>
                       <div className="relative">
                          <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                          <input 
                            required 
                            type="text" 
                            className="w-full bg-gray-50 border border-transparent rounded-md py-3 pl-12 pr-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                            value={editingProduct?.name || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                          />
                       </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                       <div className="space-y-2">
                          <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Preço Atual</label>
                          <input 
                            required 
                            type="number" step="0.01"
                            className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                            value={editingProduct?.price || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) })}
                          />
                       </div>
                       <div className="space-y-2">
                          <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Preço Original</label>
                          <input 
                            type="number" step="0.01"
                            className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                            value={editingProduct?.old_price || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, old_price: parseFloat(e.target.value) })}
                          />
                       </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Link de Afiliado (DeepLink)</label>
                    <div className="relative">
                       <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                       <input 
                         required 
                         type="url" 
                         className="w-full bg-gray-50 border border-transparent rounded-md py-3 pl-12 pr-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                         value={editingProduct?.affiliate_url || ''}
                         onChange={(e) => setEditingProduct({ ...editingProduct, affiliate_url: e.target.value })}
                       />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Plataforma</label>
                    <select 
                      className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                      value={editingProduct?.platform || 'shopee'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, platform: e.target.value })}
                    >
                      <option value="shopee">Shopee</option>
                      <option value="amazon">Amazon</option>
                      <option value="aliexpress">AliExpress</option>
                      <option value="mercadolivre">Mercado Livre</option>
                      <option value="magalu">Magalu</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Categoria do Produto</label>
                    <select 
                      className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all font-outfit"
                      value={editingProduct?.category || 'Eletrônicos'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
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
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Cupom de Desconto (Opcional)</label>
                    <div className="relative">
                       <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                       <input 
                         type="text" 
                         placeholder="Ex: PROMO10"
                         className="w-full bg-gray-50 border border-transparent rounded-md py-3 pl-12 pr-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all uppercase"
                         value={editingProduct?.coupon_code || ''}
                         onChange={(e) => setEditingProduct({ ...editingProduct, coupon_code: e.target.value.toUpperCase() })}
                       />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="flex items-center gap-3 cursor-pointer group">
                      <div className="relative">
                        <input 
                          type="checkbox" 
                          className="sr-only peer"
                          checked={editingProduct?.whatsapp_notify || false}
                          onChange={(e) => setEditingProduct({ ...editingProduct, whatsapp_notify: e.target.checked })}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </div>
                      <div>
                        <span className="text-sm font-bold text-gray-700 group-hover:text-emerald-600 transition-colors">WhatsApp</span>
                        <p className="text-[9px] text-gray-400 font-medium">Evolution API</p>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer group">
                      <div className="relative">
                        <input 
                          type="checkbox" 
                          className="sr-only peer"
                          checked={editingProduct?.telegram_notify || false}
                          onChange={(e) => setEditingProduct({ ...editingProduct, telegram_notify: e.target.checked })}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </div>
                      <div>
                        <span className="text-sm font-bold text-gray-700 group-hover:text-blue-600 transition-colors">Telegram</span>
                        <p className="text-[9px] text-gray-400 font-medium">Bot API</p>
                      </div>
                    </label>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Destaques (Bullets - 1 por linha)</label>
                    <textarea 
                      rows={4}
                      className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                      value={Array.isArray(editingProduct?.bullet_points) ? editingProduct?.bullet_points.join('\n') : (editingProduct?.bullet_points as unknown as string || '')}
                      onChange={(e) => setEditingProduct({ ...editingProduct, bullet_points: e.target.value as any })}
                      placeholder="Frete Grátis&#10;Melhor Preço do Ano&#10;Garantia de 1 Ano"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 block ml-1">Descrição (opcional)</label>
                    <textarea 
                      rows={3}
                      className="w-full bg-gray-50 border border-transparent rounded-md py-3 px-4 font-bold text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all"
                      value={editingProduct?.description || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    />
                  </div>

                  <button 
                    disabled={loading}
                    className="w-full bg-slate-900 text-white py-4 rounded-md font-bold text-xs uppercase tracking-[0.2em] shadow-sm hover:bg-slate-800 transition-all flex items-center justify-center gap-2 group"
                  >
                    {loading ? <Loader2 className="animate-spin" size={18} /> : (
                      <>
                        <Save size={18} className="translate-y-[-1px]" />
                        Confirmar Postagem
                      </>
                    )}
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
