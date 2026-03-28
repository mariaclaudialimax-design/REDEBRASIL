import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Banner } from '@/src/types';
import { 
  Plus, Edit2, Trash2, Maximize, Save, X, Image as ImageIcon, 
  Link as LinkIcon, Power, PowerOff, UploadCloud, RefreshCw, GripVertical
} from 'lucide-react';

export function BannersTab() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Partial<Banner> | null>(null);
  const [saving, setSaving] = useState(false);
  
  // Imagem Source Type: 'upload' or 'url'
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
    } catch (err: any) {
      console.error('Erro ao buscar banners:', err);
    } finally {
      setLoading(false);
    }
  }

  // --- Função de Compressão Nativa (Super Leve, Transformando em WebP) ---
  const compressImage = (file: File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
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
          if (!ctx) return reject(new Error('Canvas context not available'));
          ctx.drawImage(img, 0, 0, width, height);
          
          // Alta qualidade, baixo tamanho usando WEBP (0.85% quality)
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed to create blob'));
          }, 'image/webp', 0.85);
        };
        img.onerror = (e) => reject(e);
      };
      reader.onerror = (e) => reject(e);
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, targetField: 'image_url' | 'image_mobile_url') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (targetField === 'image_mobile_url') setUploadingMobileImage(true);
    else setUploadingImage(true);
    
    try {
      // Comprime a imagem brutalmente retendo qualidade antes de fazer o upload
      const compressedBlob = await compressImage(file);
      
      const fileName = `banners/${Date.now()}_${Math.random().toString(36).substring(7)}.webp`;
      const { error: uploadError } = await supabase.storage
        .from('images')
        .upload(fileName, compressedBlob, { 
           contentType: 'image/webp',
           upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
      setEditingBanner(prev => prev ? { ...prev, [targetField]: publicUrl } : null);
      
    } catch (err: any) {
      alert('Erro ao fazer upload da imagem: ' + err.message);
    } finally {
      if (targetField === 'image_mobile_url') setUploadingMobileImage(false);
      else setUploadingImage(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner || !editingBanner.title || !editingBanner.image_url) return;
    setSaving(true);
    
    try {
      const bannerData = {
        title: editingBanner.title,
        image_url: editingBanner.image_url,
        image_mobile_url: editingBanner.image_mobile_url || null,
        target_url: editingBanner.target_url || null,
        position: editingBanner.position || 'home_top',
        active: editingBanner.active ?? true,
        order_index: editingBanner.order_index || 0
      };

      const response = await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bannerData, id: editingBanner.id })
      });

      if (!response.ok) throw new Error('Erro ao salvar via API');

      setIsModalOpen(false);
      setEditingBanner(null);
      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao salvar o banner: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza? Isso vai remover o banner do site.')) return;
    try {
      const response = await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bannerData: { active: false }, // Soft delete or we could do a real delete
          id,
          action: 'delete' 
        })
      });
      
      // Real delete on Supabase for data integrity
      const { error } = await supabase.from('banners').delete().eq('id', id);
      if (error) throw error;

      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao deletar: ' + err.message);
    }
  };

  const handleToggleActive = async (banner: Banner) => {
    try {
      const bannerData = { active: !banner.active };
      const response = await fetch('/api/save-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bannerData, id: banner.id })
      });
      
      if (!response.ok) throw new Error('Erro ao atualizar status');
      await fetchBanners();
    } catch (err: any) {
      alert('Erro ao atualizar status: ' + err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Dark Premium Style */}
      <div className="bg-gray-900 p-8 rounded-3xl border border-white/5 relative overflow-hidden shadow-2xl">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-primary/20 rounded-lg text-primary">
                <ImageIcon size={20} />
              </div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Gestão de Banners</h2>
            </div>
            <p className="text-gray-400 text-sm max-w-lg">
              Controle as áreas VIPs, carrosséis e banners in-feed do site. 
              Personalize a jornada do seu usuário com ofertas de alto impacto.
            </p>
          </div>

          <button 
            onClick={() => {
              setEditingBanner({ 
                 position: 'home_top', 
                 active: true, 
                 order_index: 0 
              });
              setImageSourceMode('upload');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 px-8 py-4 bg-primary text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
          >
            <Plus size={20} />
            Novo Banner
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full py-12 flex justify-center text-gray-400">
             <RefreshCw className="animate-spin" />
          </div>
        ) : banners.length === 0 ? (
          <div className="col-span-full py-12 text-center text-gray-400 bg-white border border-dashed border-gray-200 rounded-md">
             <ImageIcon size={48} className="mx-auto mb-4 opacity-50" />
             <p className="font-bold">Nenhum banner configurado ainda.</p>
          </div>
        ) : (
          banners.map((banner) => (
            <div key={banner.id} className="bg-white rounded-[24px] border border-gray-100 overflow-hidden shadow-sm group hover:shadow-2xl transition-all flex flex-col">
               <div className="relative aspect-video bg-gray-100 overflow-hidden">
                  <img src={banner.image_url} alt={banner.title} className={`w-full h-full object-contain object-center p-2 transition-transform group-hover:scale-105 ${!banner.active ? 'grayscale opacity-50' : ''}`} />
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white px-3 py-1 rounded-full text-[10px] font-bold  uppercase flex items-center gap-1 border border-white/20">
                     {banner.position === 'home_top' && 'Hero Topo'}
                     {banner.position === 'feed_inline' && 'In-Feed (Meio)'}
                     {banner.position === 'sidebar' && 'Sidebar Dir'}
                     {banner.position === 'mobile_bottom' && 'Rodapé Mobile'}
                  </div>
                  {!banner.active && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                       <span className="font-bold text-white px-4 py-2 border-2 border-white/50 rounded-full  text-xs uppercase backdrop-blur-md bg-white/10">Inativo</span>
                    </div>
                  )}
               </div>
               <div className="p-5 flex-grow flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-gray-900 truncate">{banner.title}</h3>
                    {banner.target_url && (
                      <p className="text-xs text-gray-400 mt-1 flex items-center gap-1 truncate" title={banner.target_url}>
                         <LinkIcon size={12} /> {banner.target_url}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-4 border-t border-gray-50 flex-wrap">
                     <button onClick={() => handleToggleActive(banner)} className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-xs font-bold transition-all ${banner.active ? 'bg-orange-50 text-orange-600 hover:bg-orange-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}>
                        {banner.active ? <><PowerOff size={14}/>Pausar</> : <><Power size={14}/>Ativar</>}
                     </button>
                     <button onClick={() => { setEditingBanner(banner); setIsModalOpen(true); }} className="p-2 bg-gray-50 hover:bg-gray-100 text-gray-600 rounded-md transition-colors">
                        <Edit2 size={16} />
                     </button>
                     <button onClick={() => handleDelete(banner.id)} className="p-2 bg-red-50 hover:bg-red-100 text-red-500 rounded-md transition-colors">
                        <Trash2 size={16} />
                     </button>
                  </div>
               </div>
            </div>
          ))
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-md p-6 sm:p-8 w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-sm relative">
            <button
              onClick={() => { setIsModalOpen(false); setEditingBanner(null); }}
              className="absolute top-6 right-6 p-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-full transition-all"
            >
              <X size={20} />
            </button>
            
            <h3 className="text-2xl font-bold text-gray-900  uppercase mb-6">
              {editingBanner?.id ? 'Editar Banner' : 'Novo Banner'}
            </h3>

            <form onSubmit={handleSave} className="space-y-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">Título Interno</label>
                  <input
                    type="text"
                    required
                    value={editingBanner?.title || ''}
                    onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all font-medium text-gray-900"
                    placeholder="Ex: Oferta Relâmpago Shopee"
                  />
                </div>

                <div>
                   <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">Posição do Banner</label>
                   <select
                     value={editingBanner?.position || 'home_top'}
                     onChange={(e) => setEditingBanner({ ...editingBanner, position: e.target.value as any })}
                     className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all font-medium text-gray-900"
                   >
                     <option value="home_top">Hero Principal (Largura Total)</option>
                     <option value="feed_inline">In-Feed (No Topo E intercalado com Produtos)</option>
                     <option value="sidebar">Barra Lateral (Apenas Desktop)</option>
                     <option value="mobile_bottom">Fixo no Rodapé (Apenas Mobile)</option>
                   </select>
                </div>

                <div className="p-4 bg-gray-50 border border-gray-100 rounded-md space-y-4">
                   <div className="flex items-center gap-4 border-b border-gray-200 pb-4">
                      <button type="button" onClick={() => setImageSourceMode('upload')} className={`flex-1 font-bold text-xs py-2 rounded-md transition-all ${imageSourceMode === 'upload' ? 'bg-primary text-white' : 'text-gray-400 hover:bg-gray-200'}`}>Upload e Compressão</button>
                      <button type="button" onClick={() => setImageSourceMode('url')} className={`flex-1 font-bold text-xs py-2 rounded-md transition-all ${imageSourceMode === 'url' ? 'bg-primary text-white' : 'text-gray-400 hover:bg-gray-200'}`}>Inserir Link Base</button>
                   </div>

                   {imageSourceMode === 'url' ? (
                     <div className="space-y-4">
                       <div>
                         <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">URL da Imagem (Desktop / Padrão)</label>
                         <input
                           type="url"
                           required={imageSourceMode === 'url'}
                           value={editingBanner?.image_url || ''}
                           onChange={(e) => setEditingBanner({ ...editingBanner, image_url: e.target.value })}
                           className="w-full px-4 py-3 bg-white border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm font-medium"
                           placeholder="https://exemplo.com/imagem-desktop.png"
                         />
                       </div>
                       {(editingBanner?.position === 'home_top' || editingBanner?.position === 'feed_inline') && (
                         <div>
                           <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">URL da Imagem (Apenas Mobile) - Opcional mas recomendado</label>
                           <input
                             type="url"
                             value={editingBanner?.image_mobile_url || ''}
                             onChange={(e) => setEditingBanner({ ...editingBanner, image_mobile_url: e.target.value })}
                             className="w-full px-4 py-3 bg-white border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm font-medium"
                             placeholder="https://exemplo.com/imagem-mobile.png"
                           />
                         </div>
                       )}
                     </div>
                   ) : (
                     <div className="space-y-4">
                        <div className="relative">
                           <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">
                             Envie a Imagem (Desktop / Padrão)
                             {editingBanner?.position === 'home_top' && ' • Rec: 1920x450 (Ultra Wide)'}
                             {editingBanner?.position === 'feed_inline' && ' • Rec: 1200x280'}
                             {editingBanner?.position === 'sidebar' && ' • Rec: 600x600'}
                             {editingBanner?.position === 'mobile_bottom' && ' • Rec: 1080x250'}
                           </label>
                           <div className={`border-2 border-dashed rounded-md p-8 flex flex-col items-center justify-center text-center transition-all bg-white relative overflow-hidden ${uploadingImage ? 'border-primary bg-gray-50' : 'border-gray-200 hover:border-primary/50'}`}>
                              {uploadingImage ? (
                                <>
                                  <RefreshCw size={32} className="text-primary animate-spin mb-2" />
                                  <p className="text-xs font-bold text-gray-600">Comprimindo (WebP) e enviando...</p>
                                </>
                              ) : editingBanner?.image_url ? (
                                <>
                                  <img src={editingBanner.image_url} className="absolute inset-0 w-full h-full object-cover blur-sm opacity-20" />
                                  <ImageIcon size={32} className="text-emerald-500 mb-2 z-10" />
                                  <p className="text-xs font-bold text-gray-900 z-10">Imagem salva no servidor.</p>
                                  <span className="text-[10px] font-medium text-gray-500 mt-1 z-10">Clique para enviar outra</span>
                                </>
                              ) : (
                                <>
                                  <UploadCloud size={32} className="text-gray-400 mb-2" />
                                  <p className="text-xs font-bold text-gray-600">Arraste ou clique para enviar</p>
                                  <span className="text-[10px] font-medium text-gray-400 mt-1">O sistema irá redimensionar e converter para WebP automaticamente.</span>
                                </>
                              )}
                              <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'image_url')} disabled={uploadingImage} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                           </div>
                        </div>

                        {(editingBanner?.position === 'home_top' || editingBanner?.position === 'feed_inline') && (
                           <div className="relative mt-4">
                              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">
                                Envie a Imagem (Mobile) - Opcional
                                {editingBanner?.position === 'home_top' && ' • Rec: 1080x460 (Ultra-Wide)'}
                                {editingBanner?.position === 'feed_inline' && ' • Rec: 1080x340 (Largo)'}
                              </label>
                              <div className={`border-2 border-dashed rounded-md p-6 flex flex-col items-center justify-center text-center transition-all bg-white relative overflow-hidden ${uploadingMobileImage ? 'border-primary bg-gray-50' : 'border-gray-200 hover:border-primary/50'}`}>
                                 {uploadingMobileImage ? (
                                   <>
                                     <RefreshCw size={24} className="text-primary animate-spin mb-2" />
                                     <p className="text-xs font-bold text-gray-600">Enviando...</p>
                                   </>
                                 ) : editingBanner?.image_mobile_url ? (
                                   <>
                                     <img src={editingBanner.image_mobile_url} className="absolute inset-0 w-full h-full object-cover blur-sm opacity-20" />
                                     <ImageIcon size={24} className="text-emerald-500 mb-2 z-10" />
                                     <p className="text-xs font-bold text-gray-900 z-10">Ok!</p>
                                   </>
                                 ) : (
                                   <>
                                     <UploadCloud size={24} className="text-gray-400 mb-2" />
                                     <p className="text-xs font-bold text-gray-600">Upload Mobile</p>
                                   </>
                                 )}
                                 <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'image_mobile_url')} disabled={uploadingMobileImage} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                              </div>
                           </div>
                        )}
                     </div>
                   )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">URL de Destino (Opcional)</label>
                  <input
                    type="url"
                    value={editingBanner?.target_url || ''}
                    onChange={(e) => setEditingBanner({ ...editingBanner, target_url: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all font-medium text-gray-900"
                    placeholder="Para onde o banner leva quando clicado?"
                  />
                </div>

                <div className="flex gap-4">
                   <div className="flex-1">
                      <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2">Status Inicial</label>
                      <button type="button" onClick={() => setEditingBanner({ ...editingBanner, active: !editingBanner?.active })} className={`w-full flex items-center justify-center gap-2 py-3 rounded-md text-xs font-bold transition-all border ${editingBanner?.active ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                         {editingBanner?.active ? <><Power size={16}/> Ativo Agora</> : <><PowerOff size={16}/> Inativo/Rascunho</>}
                      </button>
                   </div>
                   <div className="w-1/3">
                      <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide text-gray-500 mb-2" title="Define a ordem no carrossel">Ordem (#)</label>
                      <input
                        type="number"
                        min="0"
                        value={editingBanner?.order_index || 0}
                        onChange={(e) => setEditingBanner({ ...editingBanner, order_index: parseInt(e.target.value) || 0 })}
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all font-medium text-gray-900"
                      />
                   </div>
                </div>

              </div>

              <div className="pt-6 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-gray-900 hover:bg-black text-white font-bold uppercase  text-sm rounded-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? <RefreshCw className="animate-spin" size={20} /> : <Save size={20} />}
                  {saving ? 'Salvando...' : 'Salvar Banner Principal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
