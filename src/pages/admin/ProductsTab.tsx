import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { 
  Plus, Edit2, Trash2, ExternalLink, 
  Save, X, Loader2, Image as ImageIcon, Link as LinkIcon, Tag, Upload, Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function ProductsTab() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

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
      const shortUrl = `${window.location.origin}/go/${slug}`;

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
        platform: editingProduct.platform,
      };

      let error;
      if (editingProduct.id) {
        const { error: err } = await supabase
          .from('products')
          .update(productData)
          .eq('id', editingProduct.id);
        error = err;
      } else {
        const { error: err } = await supabase
          .from('products')
          .insert([productData]);
        error = err;
      }

      if (error) throw error;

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
    if (window.confirm('Tem certeza que deseja excluir este produto?')) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (!error) fetchProducts();
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input 
            type="text" 
            placeholder="Buscar produtos..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl shadow-sm focus:ring-2 focus:ring-primary outline-none transition-all"
          />
        </div>
        <button
          onClick={() => {
            setEditingProduct({
              name: '',
              description: '',
              price: 0,
              old_price: 0,
              image_url: '',
              affiliate_url: '',
              platform: 'Shopee',
              bullet_points: []
            });
            setIsModalOpen(true);
          }}
          className="bg-primary text-gray-900 px-8 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-primary-dark transition-all shadow-lg shadow-yellow-100"
        >
          <Plus size={20} /> Novo Produto
        </button>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider">Produto</th>
              <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider text-center">Plataforma</th>
              <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider text-center">Preço</th>
              <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredProducts.map((product) => (
              <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-4">
                    <img 
                      src={product.image_url} 
                      alt="" 
                      className="w-12 h-12 rounded-lg object-cover bg-gray-100 border border-gray-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <div className="font-bold text-gray-900">{product.name}</div>
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <span>/{product.slug}</span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 text-center">
                  <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                    {product.platform}
                  </span>
                </td>
                <td className="px-6 py-4 text-center">
                  <div className="font-bold text-gray-900">R$ {product.price.toFixed(2)}</div>
                  {product.old_price > 0 && (
                    <div className="text-xs text-gray-400 line-through">R$ {product.old_price.toFixed(2)}</div>
                  )}
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex justify-end gap-2 text-gray-400">
                    <a href={`/produto/${product.slug}`} target="_blank" className="p-2 hover:text-primary-dark transition-colors"><ExternalLink size={18}/></a>
                    <button onClick={() => { setEditingProduct(product); setIsModalOpen(true); }} className="p-2 hover:text-primary-dark transition-colors"><Edit2 size={18}/></button>
                    <button onClick={() => handleDelete(product.id)} className="p-2 hover:text-red-600 transition-colors"><Trash2 size={18}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredProducts.length === 0 && (
          <div className="text-center py-20 text-gray-500 font-medium">
            {loading ? <Loader2 className="animate-spin mx-auto text-primary" size={32} /> : 'Nenhum produto cadastrado ainda.'}
          </div>
        )}
      </div>

      {/* Modal Render Logic Reused and Styled */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl"
          >
            <div className="p-8 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-2xl font-bold text-gray-900">{editingProduct?.id ? 'Editar Produto' : 'Novo Produto'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={24} /></button>
            </div>

            <form onSubmit={handleSave} className="p-8 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Nome do Produto</label>
                    <div className="relative">
                      <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input type="text" required value={editingProduct?.name || ''} 
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Preço Atual</label>
                      <input type="number" step="0.01" required value={editingProduct?.price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Preço Antigo</label>
                      <input type="number" step="0.01" value={editingProduct?.old_price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, old_price: parseFloat(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Plataforma</label>
                    <select value={editingProduct?.platform || 'Shopee'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, platform: e.target.value })}
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                    >
                      <option value="Shopee">Shopee</option>
                      <option value="Amazon">Amazon</option>
                      <option value="Mercado Livre">Mercado Livre</option>
                      <option value="AliExpress">AliExpress</option>
                      <option value="Outra">Outra</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Upload de Imagem</label>
                    <label 
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      className={`flex flex-col items-center justify-center gap-2 px-4 py-8 bg-gray-50 border-2 border-dashed ${dragActive ? 'border-primary bg-primary/10' : 'border-gray-200'} rounded-xl cursor-pointer hover:border-primary-dark transition-all`}
                    >
                      {uploading ? (
                        <div className="flex flex-col items-center gap-2">
                          <Loader2 className="animate-spin text-primary" size={32} />
                          <span className="text-sm font-bold text-gray-500">Fazendo upload...</span>
                        </div>
                      ) : (
                        <>
                          <Upload size={32} className={dragActive ? "text-primary" : "text-gray-400"} />
                          <span className="text-gray-600 font-bold">
                            {dragActive ? "Solte a imagem aqui..." : "Clique ou arraste a imagem (.webp, .png, .jpg)"}
                          </span>
                        </>
                      )}
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">URL da Imagem</label>
                    <div className="relative">
                      <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input type="url" value={editingProduct?.image_url || ''} 
                        onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Link de Afiliado</label>
                    <div className="relative">
                      <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input type="url" required value={editingProduct?.affiliate_url || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, affiliate_url: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Benefícios (Um por linha)</label>
                <textarea rows={3} value={Array.isArray(editingProduct?.bullet_points) ? editingProduct?.bullet_points.join('\n') : editingProduct?.bullet_points || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, bullet_points: e.target.value as any })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  placeholder="Frete Grátis&#10;Melhor Preço" />
              </div>

              <div className="flex justify-end gap-4 pt-4 sticky bottom-0 bg-white py-4 border-t border-gray-100 -mx-8 px-8 rounded-b-3xl">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-8 py-4 text-gray-500 font-bold hover:text-gray-900 transition-colors">Cancelar</button>
                <button type="submit" disabled={loading} className="bg-primary text-gray-900 px-12 py-4 rounded-xl font-bold flex items-center gap-2 hover:bg-primary-dark transition-all shadow-lg shadow-yellow-100">
                  {loading ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Salvar Produto</>}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
