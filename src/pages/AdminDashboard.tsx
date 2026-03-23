import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { motion } from 'motion/react';
import { 
  Plus, Edit2, Trash2, ExternalLink, 
  LogOut, Save, X, Loader2, Settings as SettingsIcon,
  Image as ImageIcon, Link as LinkIcon, Tag, Upload
} from 'lucide-react';

export function AdminDashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploading, setUploading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    checkUser();
    fetchProducts();
    fetchSettings();
  }, []);

  async function fetchSettings() {
    const { data } = await supabase.from('settings').select('*').eq('id', 'global').single();
    if (data) setSettings(data);
    else setSettings({ 
      id: 'global', 
      meta_pixel_id: '', 
      meta_access_token: '',
      meta_test_event_code: '',
      ga_id: '', 
      ga_api_secret: '',
      gads_id: '', 
      gads_label: '' 
    });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('settings').upsert(settings);
    if (!error) setIsSettingsOpen(false);
    else alert('Erro ao salvar configurações');
    setLoading(false);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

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

      // Note: Supabase can transform to webp via URL parameters if using Pro plan or specific config
      // We append transform params if supported, otherwise just use the public URL
      const optimizedUrl = `${publicUrl}?width=800&quality=80&format=webp`;
      
      setEditingProduct({ ...editingProduct, image_url: optimizedUrl });
    } catch (err: any) {
      alert('Erro no upload: ' + err.message);
    } finally {
      setUploading(false);
    }
  }

  async function checkUser() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) {
        navigate('/admin');
      }
    } catch (err) {
      console.error('Session check error:', err);
      navigate('/admin');
    }
  }

  async function fetchProducts() {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setProducts(data);
    } catch (err: any) {
      console.error('Fetch products error:', err);
      alert('Erro ao carregar produtos. Verifique se a tabela "products" existe no Supabase.');
    } finally {
      setLoading(false);
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/admin');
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
      
      // Automatic URL Shortener: In a real app, this would call a dedicated service
      // Here we simulate it by creating a local redirect path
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
      console.error('Save product error:', err);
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

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-12">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Painel de Controle</h1>
          <p className="text-gray-500">Gerencie seus produtos e ofertas de afiliados.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="bg-white text-gray-600 border border-gray-200 px-4 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all"
          >
            <SettingsIcon size={20} />
          </button>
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
            className="bg-primary text-gray-900 px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-primary-dark transition-all shadow-lg shadow-yellow-100"
          >
            <Plus size={20} /> Novo Produto
          </button>
          <button
            onClick={() => navigate('/')}
            className="bg-white text-gray-600 border border-gray-200 px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all"
          >
            <ExternalLink size={20} /> Ver Site
          </button>
          <button
            onClick={handleLogout}
            className="bg-white text-gray-600 border border-gray-200 px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all"
          >
            <LogOut size={20} /> Sair
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider">Produto</th>
                <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider">Preço</th>
                <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider">Plataforma</th>
                <th className="px-6 py-4 text-sm font-bold text-gray-700 uppercase tracking-wider text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((product) => (
                <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      <img 
                        src={product.image_url} 
                        alt="" 
                        className="w-12 h-12 rounded-lg object-cover bg-gray-100"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <div className="font-bold text-gray-900">{product.name}</div>
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          <span>/{product.slug}</span>
                          {product.short_url && (
                            <span className="flex items-center gap-1 text-primary-dark">
                              <LinkIcon size={10} /> {product.short_url.replace(/^https?:\/\//, '')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-bold text-gray-900">R$ {product.price.toFixed(2)}</div>
                    {product.old_price > 0 && (
                      <div className="text-xs text-gray-400 line-through">R$ {product.old_price.toFixed(2)}</div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-xs font-bold">
                      {product.platform}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <a
                        href={`/produto/${product.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-gray-400 hover:text-primary-dark transition-colors"
                        title="Ver produto"
                      >
                        <ExternalLink size={18} />
                      </a>
                      <button
                        onClick={() => {
                          setEditingProduct(product);
                          setIsModalOpen(true);
                        }}
                        className="p-2 text-gray-400 hover:text-primary-dark transition-colors"
                        title="Editar"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(product.id)}
                        className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                        title="Excluir"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && (
            <div className="text-center py-20 text-gray-500">
              Nenhum produto cadastrado ainda.
            </div>
          )}
        </div>
      )}

      {/* Modal CRUD */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl"
          >
            <div className="p-8 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-2xl font-bold text-gray-900">
                {editingProduct?.id ? 'Editar Produto' : 'Novo Produto'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-8 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Nome do Produto</label>
                    <div className="relative">
                      <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="text"
                        required
                        value={editingProduct?.name || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Preço Atual</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={editingProduct?.price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Preço Antigo</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editingProduct?.old_price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, old_price: parseFloat(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Plataforma</label>
                    <select
                      value={editingProduct?.platform || 'Shopee'}
                      onChange={(e) => setEditingProduct({ ...editingProduct, platform: e.target.value })}
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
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
                    <div className="flex gap-2">
                      <label className="flex-grow flex items-center justify-center gap-2 px-4 py-3 bg-gray-50 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-primary-dark transition-all">
                        {uploading ? <Loader2 className="animate-spin text-primary-dark" /> : <><Upload size={18} /> Selecionar Arquivo</>}
                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">URL da Imagem (ou use o upload)</label>
                    <div className="relative">
                      <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="url"
                        required
                        value={editingProduct?.image_url || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Link de Afiliado</label>
                    <div className="relative">
                      <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="url"
                        required
                        value={editingProduct?.affiliate_url || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, affiliate_url: e.target.value })}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Slug (Opcional)</label>
                    <input
                      type="text"
                      placeholder="gerado-automaticamente"
                      value={editingProduct?.slug || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, slug: e.target.value })}
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Benefícios (Um por linha)</label>
                <textarea
                  rows={4}
                  value={Array.isArray(editingProduct?.bullet_points) ? editingProduct?.bullet_points.join('\n') : editingProduct?.bullet_points || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, bullet_points: e.target.value as any })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="Frete Grátis&#10;Melhor Preço do Mercado&#10;Garantia de 1 Ano"
                ></textarea>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Descrição Curta</label>
                <textarea
                  rows={4}
                  required
                  value={editingProduct?.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                ></textarea>
              </div>

              <div className="flex justify-end gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-8 py-4 text-gray-600 font-bold hover:text-gray-900 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-primary text-gray-900 px-12 py-4 rounded-xl font-bold flex items-center gap-2 hover:bg-primary-dark transition-all disabled:opacity-50 shadow-lg shadow-yellow-100"
                >
                  {loading ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Salvar Produto</>}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
      {/* Modal Settings */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl"
          >
            <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-white z-10 rounded-t-3xl">
              <h2 className="text-2xl font-bold text-gray-900">Configurações de Tracking</h2>
              <button onClick={() => setIsSettingsOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Meta Pixel ID</label>
                  <input
                    type="text"
                    placeholder="Ex: 1234567890"
                    value={settings?.meta_pixel_id || ''}
                    onChange={(e) => setSettings({ ...settings, meta_pixel_id: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">ID do Pixel do Facebook para eventos de PageView e AddToCart.</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Meta Access Token (CAPI)</label>
                  <input
                    type="password"
                    placeholder="EAAB..."
                    value={settings?.meta_access_token || ''}
                    onChange={(e) => setSettings({ ...settings, meta_access_token: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">Token de acesso para a Conversion API (Server-side).</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Meta Test Event Code</label>
                  <input
                    type="text"
                    placeholder="Ex: TEST12345"
                    value={settings?.meta_test_event_code || ''}
                    onChange={(e) => setSettings({ ...settings, meta_test_event_code: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">Código para testar eventos no Gerenciador de Eventos.</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">GA4 Measurement ID</label>
                  <input
                    type="text"
                    placeholder="Ex: G-XXXXXXXXXX"
                    value={settings?.ga_id || ''}
                    onChange={(e) => setSettings({ ...settings, ga_id: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">ID de Mensuração do Google Analytics 4.</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">GA4 API Secret</label>
                  <input
                    type="password"
                    placeholder="Ex: xxxxxxxxxxxxxxxx"
                    value={settings?.ga_api_secret || ''}
                    onChange={(e) => setSettings({ ...settings, ga_api_secret: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">API Secret para o Measurement Protocol (Server-side).</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Google Ads ID</label>
                  <input
                    type="text"
                    placeholder="Ex: AW-123456789"
                    value={settings?.gads_id || ''}
                    onChange={(e) => setSettings({ ...settings, gads_id: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">ID da conta Google Ads (AW-...).</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Google Ads Label (Conversão)</label>
                  <input
                    type="text"
                    placeholder="Ex: AbC-DeF_GhI"
                    value={settings?.gads_label || ''}
                    onChange={(e) => setSettings({ ...settings, gads_label: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary outline-none"
                  />
                  <p className="mt-1 text-xs text-gray-400">Rótulo de conversão para o clique no CTA.</p>
                </div>
              </div>

              <div className="flex justify-end gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-8 py-4 text-gray-600 font-bold hover:text-gray-900 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-primary text-gray-900 px-12 py-4 rounded-xl font-bold flex items-center gap-2 hover:bg-primary-dark transition-all disabled:opacity-50 shadow-lg shadow-yellow-100"
                >
                  {loading ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Salvar Configurações</>}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
