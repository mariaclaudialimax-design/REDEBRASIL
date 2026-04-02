import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Banner } from '@/src/types';
import { AnimatePresence, motion } from 'motion/react';
import { Edit2, Image as ImageIcon, Loader2, Plus, Power, PowerOff, Save, Trash2, UploadCloud, X } from 'lucide-react';

export function BannersTab() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Partial<Banner> | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageSourceMode, setImageSourceMode] = useState<'upload' | 'url'>('url');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingMobileImage, setUploadingMobileImage] = useState(false);

  useEffect(() => {
    fetchBanners();
  }, []);

  async function fetchBanners() {
    try {
      const { data, error } = await supabase
        .from('banners')
        .select('*')
        .order('position', { ascending: true })
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: false });
      if (error) throw error;
      setBanners(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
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
          const MAX_WIDTH = 1920;
          let width = img.width;
          let height = img.height;
          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas indisponível'));
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha no blob'))), 'image/webp', 0.85);
        };
        img.onerror = (e) => reject(e);
      };
      reader.onerror = (e) => reject(e);
    });

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, targetField: 'image_url' | 'image_mobile_url') {
    const file = e.target.files?.[0];
    if (!file) return;
    if (targetField === 'image_mobile_url') setUploadingMobileImage(true);
    else setUploadingImage(true);
    try {
      const compressedBlob = await compressImage(file);
      const uploadFile = new File([compressedBlob], `${file.name.replace(/\.[^.]+$/, '') || 'banner'}.webp`, {
        type: 'image/webp',
      });
      const body = new FormData();
      body.append('file', uploadFile);
      body.append('folder', 'banners');

      const response = await fetch('/api/upload-image', {
        method: 'POST',
        body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Falha no upload');
      setEditingBanner((prev) => (prev ? { ...prev, [targetField]: result.url } : null));
    } catch (err: any) {
      alert('Erro no upload: ' + err.message);
    } finally {
      if (targetField === 'image_mobile_url') setUploadingMobileImage(false);
      else setUploadingImage(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBanner || !editingBanner.title || !editingBanner.image_url) return;
    setSaving(true);
    try {
      const bannerData = {
        title: editingBanner.title,
        image_url: editingBanner.image_url,
        image_mobile_url: editingBanner.image_mobile_url || null,
        target_url: editingBanner.target_url || null,
        position: editingBanner.position || 'hero_feature',
        active: editingBanner.active ?? true,
        order_index: editingBanner.order_index || 0,
      };
      const response = await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bannerData, id: editingBanner.id }),
      });
      if (!response.ok) throw new Error('Falha ao salvar');
      setIsModalOpen(false);
      setEditingBanner(null);
      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao salvar: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Remover este banner?')) return;
    try {
      await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bannerData: { active: false }, id, action: 'delete' }),
      });
      const { error } = await supabase.from('banners').delete().eq('id', id);
      if (error) throw error;
      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message);
    }
  }

  async function handleToggleActive(banner: Banner) {
    try {
      const response = await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bannerData: { active: !banner.active }, id: banner.id }),
      });
      if (!response.ok) throw new Error('Falha ao atualizar');
      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao atualizar: ' + err.message);
    }
  }

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Banners</h2>
          <p className="text-xs text-slate-500">Gestão de criativos desktop e mobile</p>
        </div>
        <button
          onClick={() => {
            setEditingBanner({ position: 'hero_feature', active: true, order_index: 0 });
            setImageSourceMode('upload');
            setIsModalOpen(true);
          }}
          className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800"
        >
          <Plus size={16} /> Novo banner
        </button>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="animate-spin text-blue-600" size={28} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {banners.map((banner) => (
            <div key={banner.id} className="ui-card overflow-hidden">
              <div className="aspect-video bg-[#f3f3f3] border-b border-[#efefef]">
                <img src={banner.image_url} alt={banner.title} className={`h-full w-full object-contain p-2 ${!banner.active ? 'grayscale opacity-60' : ''}`} />
              </div>
              <div className="p-3 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 line-clamp-1">{banner.title}</h3>
                  <p className="text-xs text-slate-500">{formatBannerPosition(banner.position)}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleToggleActive(banner)}
                    className={`ui-btn-secondary flex-1 px-3 py-2 text-xs ${
                      banner.active ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100' : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {banner.active ? <PowerOff size={12} /> : <Power size={12} />}
                    {banner.active ? 'Pausar' : 'Ativar'}
                  </button>
                  <button
                    onClick={() => {
                      setEditingBanner(banner);
                      setImageSourceMode('url');
                      setIsModalOpen(true);
                    }}
                    className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]"
                  >
                    <Edit2 size={14} className="mx-auto" />
                  </button>
                  <button
                    onClick={() => handleDelete(banner.id)}
                    className="h-8 w-8 rounded-md border border-[#f2d4d4] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={14} className="mx-auto" />
                  </button>
                </div>
              </div>
            </div>
          ))}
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
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto ui-card"
            >
              <div className="flex items-center justify-between border-b border-[#efefef] px-5 py-4">
                <h3 className="text-base font-semibold text-slate-900">{editingBanner?.id ? 'Editar banner' : 'Novo banner'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                  <X size={14} className="mx-auto" />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-5 space-y-3">
                <Field label="Título" value={editingBanner?.title || ''} onChange={(v) => setEditingBanner({ ...editingBanner, title: v })} required />
                <SelectField
                  label="Posição"
                  value={editingBanner?.position || 'hero_feature'}
                  onChange={(v) => setEditingBanner({ ...editingBanner, position: v as any })}
                  options={['hero_feature', 'home_top', 'feed_inline', 'sidebar', 'mobile_bottom']}
                />

                <div className="ui-card-muted p-3 space-y-3">
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setImageSourceMode('upload')} className={`ui-btn-secondary px-3 py-2 text-xs ${imageSourceMode === 'upload' ? 'border-blue-600 bg-blue-600 text-white' : ''}`}>
                      Upload
                    </button>
                    <button type="button" onClick={() => setImageSourceMode('url')} className={`ui-btn-secondary px-3 py-2 text-xs ${imageSourceMode === 'url' ? 'border-blue-600 bg-blue-600 text-white' : ''}`}>
                      URL
                    </button>
                  </div>

                  {imageSourceMode === 'url' ? (
                    <div className="space-y-3">
                      <Field label="Imagem desktop" type="url" value={editingBanner?.image_url || ''} onChange={(v) => setEditingBanner({ ...editingBanner, image_url: v })} required />
                      <Field label="Imagem mobile (opcional)" type="url" value={editingBanner?.image_mobile_url || ''} onChange={(v) => setEditingBanner({ ...editingBanner, image_mobile_url: v })} />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <UploadBox
                        label="Imagem desktop"
                        loading={uploadingImage}
                        hasImage={Boolean(editingBanner?.image_url)}
                        onChange={(e) => handleImageUpload(e, 'image_url')}
                      />
                      <UploadBox
                        label="Imagem mobile (opcional)"
                        loading={uploadingMobileImage}
                        hasImage={Boolean(editingBanner?.image_mobile_url)}
                        onChange={(e) => handleImageUpload(e, 'image_mobile_url')}
                      />
                    </div>
                  )}
                </div>

                <Field label="URL de destino" type="url" value={editingBanner?.target_url || ''} onChange={(v) => setEditingBanner({ ...editingBanner, target_url: v })} />

                <div className="grid grid-cols-2 gap-3">
                  <label className="ui-card-muted px-3 py-2.5 flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-semibold text-slate-700">Ativo</span>
                    <input
                      type="checkbox"
                      checked={Boolean(editingBanner?.active)}
                      onChange={(e) => setEditingBanner({ ...editingBanner, active: e.target.checked })}
                    />
                  </label>
                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Ordem</label>
                    <input
                      type="number"
                      min="0"
                      value={editingBanner?.order_index || 0}
                      onChange={(e) => setEditingBanner({ ...editingBanner, order_index: parseInt(e.target.value, 10) || 0 })}
                      className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button disabled={saving || uploadingImage || uploadingMobileImage} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
                    {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Salvar banner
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
  type = 'text',
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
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

const BANNER_POSITION_LABELS: Record<string, string> = {
  hero_feature: 'Hero em destaque',
  home_top: 'Topo da home',
  feed_inline: 'Entre ofertas do feed',
  sidebar: 'Sidebar',
  mobile_bottom: 'Faixa mobile inferior',
};

function formatBannerPosition(position: string) {
  return BANNER_POSITION_LABELS[position] || position;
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
            {formatBannerPosition(option)}
          </option>
        ))}
      </select>
    </div>
  );
}

function UploadBox({
  label,
  loading,
  hasImage,
  onChange,
}: {
  label: string;
  loading: boolean;
  hasImage: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
      <div className="h-24 rounded-md border border-dashed border-[#d7d7d7] bg-white flex items-center justify-center text-xs text-slate-500 cursor-pointer hover:bg-[#fafafa]">
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 className="animate-spin text-blue-600" size={14} /> Enviando...
          </span>
        ) : hasImage ? (
          <span className="flex items-center gap-2">
            <ImageIcon size={14} className="text-emerald-600" /> Arquivo salvo
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <UploadCloud size={14} /> Clique para enviar
          </span>
        )}
        <input type="file" accept="image/*" onChange={onChange} className="hidden" />
      </div>
    </label>
  );
}
