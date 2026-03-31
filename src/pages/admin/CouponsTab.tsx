import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Coupon } from '@/src/types';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Loader2, Plus, Save, Search, Ticket, Trash2, X } from 'lucide-react';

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
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setCoupons(data || []);
    } catch (err: any) {
      alert('Erro ao carregar cupons: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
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
        const { error: err } = await supabase.from('coupons').update(couponData).eq('id', editingCoupon.id);
        error = err;
      } else {
        const { error: err } = await supabase.from('coupons').insert([couponData]);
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
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Excluir este cupom?')) return;
    const { error } = await supabase.from('coupons').delete().eq('id', id);
    if (!error) fetchCoupons();
  }

  const filteredCoupons = coupons.filter(
    (c) => c.title.toLowerCase().includes(searchTerm.toLowerCase()) || c.code.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:w-96">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar cupons..."
            className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
          />
        </div>
        <button
          onClick={() => {
            setEditingCoupon({ title: '', code: '', description: '', discount_value: '', platform: 'Shopee', affiliate_url: '' });
            setIsModalOpen(true);
          }}
          className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800"
        >
          <Plus size={16} /> Novo cupom
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredCoupons.map((coupon) => (
          <div key={coupon.id} className="ui-card p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="h-9 w-9 rounded-md border border-[#e7e7e7] bg-[#f3f3f3] flex items-center justify-center text-slate-500">
                <Ticket size={14} />
              </div>
              <button
                onClick={() => handleDelete(coupon.id)}
                className="h-8 w-8 rounded-md border border-[#f2d4d4] text-red-600 hover:bg-red-50"
              >
                <Trash2 size={14} className="mx-auto" />
              </button>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 line-clamp-2">{coupon.title}</h3>
              <p className="text-xs text-slate-500 mt-1">Código: {coupon.code}</p>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="rounded-md border border-[#e7e7e7] bg-[#f7f7f7] px-2 py-1 text-slate-600">{coupon.platform}</span>
              {coupon.discount_value && <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">{coupon.discount_value}</span>}
            </div>
            <button
              onClick={() => {
                setEditingCoupon(coupon);
                setIsModalOpen(true);
              }}
              className="ui-btn-secondary w-full px-3 py-2 text-xs"
            >
              Editar
            </button>
          </div>
        ))}
        {filteredCoupons.length === 0 && !loading && <div className="col-span-full ui-card p-8 text-center text-sm text-slate-500">Nenhum cupom encontrado.</div>}
      </div>

      {loading && (
        <div className="py-20 flex justify-center">
          <Loader2 className="animate-spin text-blue-600" size={28} />
        </div>
      )}

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-slate-900/35" />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="relative w-full max-w-2xl ui-card overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#efefef] px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{editingCoupon?.id ? 'Editar cupom' : 'Novo cupom'}</h2>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                  <X size={14} className="mx-auto" />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-5 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Field label="Título" value={editingCoupon?.title || ''} onChange={(v) => setEditingCoupon({ ...editingCoupon, title: v })} required />
                  <Field label="Código" value={editingCoupon?.code || ''} onChange={(v) => setEditingCoupon({ ...editingCoupon, code: v.toUpperCase() })} required />
                  <Field label="Desconto" value={editingCoupon?.discount_value || ''} onChange={(v) => setEditingCoupon({ ...editingCoupon, discount_value: v })} />
                  <SelectField
                    label="Plataforma"
                    value={editingCoupon?.platform || 'Shopee'}
                    onChange={(v) => setEditingCoupon({ ...editingCoupon, platform: v })}
                    options={['Shopee', 'Amazon', 'Mercado Livre', 'AliExpress', 'Outra']}
                  />
                </div>

                <Field
                  label="Link afiliado"
                  type="url"
                  value={editingCoupon?.affiliate_url || ''}
                  onChange={(v) => setEditingCoupon({ ...editingCoupon, affiliate_url: v })}
                  required
                />

                <div className="space-y-2">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Expiração</label>
                  <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      value={editingCoupon?.expiry_date ? editingCoupon.expiry_date.split('T')[0] : ''}
                      onChange={(e) => setEditingCoupon({ ...editingCoupon, expiry_date: e.target.value })}
                      className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button disabled={loading} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
                    {loading ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Salvar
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

function Field({
  label,
  value,
  onChange,
  required,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <input
        required={required}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
