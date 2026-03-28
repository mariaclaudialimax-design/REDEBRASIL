import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Coupon } from '@/src/types';
import { 
  Plus, Edit2, Trash2, Ticket, 
  Save, X, Loader2, Tag, Search, Calendar
} from 'lucide-react';
import { motion } from 'motion/react';

export function CouponsTab() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Partial<Coupon> | null>(null);

  useEffect(() => {
    fetchCoupons();
  }, []);

  async function fetchCoupons() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setCoupons(data);
    } catch (err: any) {
      console.error('Fetch coupons error:', err);
      // If table doesn't exist, we'll suggest creating it
      alert('Erro ao carregar cupons. Verifique se a tabela "coupons" existe.');
    } finally {
      setLoading(false);
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoupon) return;

    setLoading(true);
    try {
      const couponData: any = {
        title: editingCoupon.title,
        code: editingCoupon.code,
        description: editingCoupon.description,
        discount_value: editingCoupon.discount_value,
        platform: editingCoupon.platform,
        affiliate_url: editingCoupon.affiliate_url,
        expiry_date: editingCoupon.expiry_date || null,
      };

      let error;
      if (editingCoupon.id) {
        const { error: err } = await supabase
          .from('coupons')
          .update(couponData)
          .eq('id', editingCoupon.id);
        error = err;
      } else {
        const { error: err } = await supabase
          .from('coupons')
          .insert([couponData]);
        error = err;
      }

      if (error) throw error;

      setIsModalOpen(false);
      setEditingCoupon(null);
      await fetchCoupons();
    } catch (err: any) {
      alert('Erro ao salvar cupom: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir este cupom?')) {
      const { error } = await supabase.from('coupons').delete().eq('id', id);
      if (!error) fetchCoupons();
    }
  };

  const filteredCoupons = coupons.filter(c => 
    c.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Dark Premium Style */}
      <div className="bg-gray-900 p-8 rounded-3xl border border-white/5 relative overflow-hidden shadow-2xl mb-8">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-primary/20 rounded-lg text-primary">
                <Ticket size={20} />
              </div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Gestão de Cupons</h2>
            </div>
            <p className="text-gray-400 text-sm max-w-lg">
              Gerencie códigos promocionais e descontos exclusivos. 
              Aumente sua conversão oferecendo gatilhos de urgência aos seus seguidores.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
              <input 
                type="text" 
                placeholder="Buscar cupons..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-4 bg-white/5 border border-white/10 rounded-2xl text-white text-xs font-bold outline-none focus:border-primary/50 transition-all placeholder:text-gray-600"
              />
            </div>
            <button
              onClick={() => {
                setEditingCoupon({
                  title: '',
                  code: '',
                  description: '',
                  discount_value: '',
                  platform: 'Shopee',
                  affiliate_url: ''
                });
                setIsModalOpen(true);
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-primary text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
            >
              <Plus size={20} /> Novo Cupom
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCoupons.map((coupon) => (
          <motion.div 
            key={coupon.id}
            layout
            className="bg-white p-6 rounded-md border border-gray-100 shadow-sm hover:shadow-md transition-all group"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="bg-primary/10 p-3 rounded-md text-primary-dark shrink-0">
                <Ticket size={24} />
              </div>
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => { setEditingCoupon(coupon); setIsModalOpen(true); }} className="p-2 text-gray-400 hover:text-primary-dark"><Edit2 size={16}/></button>
                <button onClick={() => handleDelete(coupon.id)} className="p-2 text-gray-400 hover:text-red-500"><Trash2 size={16}/></button>
              </div>
            </div>
            
            <h3 className="font-bold text-gray-900 line-clamp-1">{coupon.title}</h3>
            <div className="mt-2 text-sm text-gray-500 font-medium">Código: <span className="text-primary-dark font-bold">{coupon.code}</span></div>
            
            <div className="mt-4 pt-4 border-t border-gray-50 flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{coupon.platform}</span>
              {coupon.discount_value && (
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">{coupon.discount_value} OFF</span>
              )}
            </div>
          </motion.div>
        ))}
        {filteredCoupons.length === 0 && !loading && (
          <div className="col-span-full text-center py-20 text-gray-400 font-medium">Nenhum cupom encontrado.</div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-2xl rounded-md shadow-sm"
          >
            <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-white z-10 rounded-t-3xl">
              <h2 className="text-2xl font-bold text-gray-900">{editingCoupon?.id ? 'Editar Cupom' : 'Novo Cupom'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={24} /></button>
            </div>

            <form onSubmit={handleSave} className="p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Título do Cupom</label>
                  <input type="text" required value={editingCoupon?.title || ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, title: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: R$ 50 OFF em Eletrônicos" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Código do Cupom</label>
                  <input type="text" required value={editingCoupon?.code || ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, code: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: BEMVINDO50" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Valor do Desconto (Opcional)</label>
                  <input type="text" value={editingCoupon?.discount_value || ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, discount_value: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: R$ 50 ou 10%" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Plataforma</label>
                  <select value={editingCoupon?.platform || 'Shopee'}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, platform: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none"
                  >
                    <option value="Shopee">Shopee</option>
                    <option value="Amazon">Amazon</option>
                    <option value="Mercado Livre">Mercado Livre</option>
                    <option value="AliExpress">AliExpress</option>
                    <option value="Outra">Outra</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Link de Afiliado/Destino</label>
                <input type="url" required value={editingCoupon?.affiliate_url || ''}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, affiliate_url: e.target.value })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="https://..." />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Data de Expiração (Opcional)</label>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input type="date" value={editingCoupon?.expiry_date ? editingCoupon.expiry_date.split('T')[0] : ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, expiry_date: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" />
                </div>
              </div>

              <div className="flex justify-end gap-4 pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-8 py-4 text-gray-500 font-bold hover:text-gray-900 transition-colors">Cancelar</button>
                <button type="submit" disabled={loading} className="bg-primary text-white px-12 py-4 rounded-md font-bold flex items-center gap-2 hover:bg-primary-dark transition-all disabled:opacity-50">
                  {loading ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Salvar Cupom</>}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
