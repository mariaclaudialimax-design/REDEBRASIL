import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { getMyEmailPreferences, saveMyEmailPreferences } from '@/src/lib/emailAudience';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';
import { User, Bookmark, Settings, LogOut, ChevronRight, ShoppingBag, Camera, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Helmet } from 'react-helmet-async';

// Helper for WebP conversion
async function convertToWebP(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context not found'));
        
        const size = 512;
        canvas.width = size;
        canvas.height = size;
        
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('WebP conversion failed'));
        }, 'image/webp', 0.85);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function Profile() {
  const [user, setUser] = useState<any>(null);
  const [savedProducts, setSavedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'saved' | 'settings'>('saved');

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  useEffect(() => {
    fetchUserAndData();
  }, []);

  async function fetchUserAndData() {
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);

    if (user) {
      try {
        const prefs = await getMyEmailPreferences();
        setNewsletterOptIn(Boolean(prefs?.record?.marketing_consent));
      } catch (prefsError) {
        console.warn('Falha ao carregar preferências de email:', prefsError);
      }

      const { data, error } = await supabase
        .from('saved_promotions')
        .select(`
          product_id,
          products (*)
        `)
        .eq('user_id', user.id);

      if (!error && data) {
        setSavedProducts(data.map((item: any) => item.products));
      }
    }
    setLoading(false);
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const handleSavePreferences = async () => {
    try {
      setSavingPreferences(true);
      await saveMyEmailPreferences(newsletterOptIn);
      alert('Preferências salvas com sucesso.');
    } catch (err: any) {
      console.error('Preference save error:', err);
      alert(err?.message || 'Não foi possível salvar as preferências.');
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      const webpBlob = await convertToWebP(file);
      const fileName = `${user.id}/avatar-${Date.now()}.webp`;
      
      const { data, error } = await supabase.storage
        .from('avatars')
        .upload(fileName, webpBlob, {
          contentType: 'image/webp',
          upsert: true
        });
      
      if (error) throw error;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      await supabase.auth.updateUser({
        data: { avatar_url: publicUrl }
      });
      
      const newUser = { 
        ...user, 
        user_metadata: { ...user.user_metadata, avatar_url: publicUrl } 
      };
      
      setUser(newUser);
      alert('Foto de perfil atualizada!');
    } catch (err: any) {
      console.error('Upload error:', err);
      alert('Erro ao carregar foto: Verifique se o bucket "avatars" existe no Supabase.');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <User size={48} className="text-gray-400" />
        </div>
        <h1 className="text-3xl font-black text-gray-900 mb-4">Acesso Restrito</h1>
        <p className="text-gray-500 mb-8">Você precisa estar logado para ver seu perfil.</p>
        <a href="/" className="bg-primary px-8 py-4 rounded-2xl font-black text-gray-900 shadow-lg shadow-yellow-100">
          Voltar para Home
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 md:py-12">
      <Helmet>
        <title>Meu Perfil | Rede Brasil Ofertas</title>
        <meta name="robots" content="noindex,nofollow" />
        <link rel="canonical" href={`${window.location.origin}/perfil`} />
      </Helmet>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar do Perfil */}
        <aside className="w-full lg:w-80 shrink-0">
          <div className="bg-white rounded-[2.5rem] p-8 shadow-sm border border-gray-100 text-center mb-6">
            <div className="relative inline-block mb-6 group cursor-pointer">
              <input 
                type="file" 
                id="avatar-input" 
                className="hidden" 
                accept="image/*"
                onChange={handleAvatarChange}
                disabled={uploading}
              />
              <label htmlFor="avatar-input" className="cursor-pointer block relative">
                <img 
                  src={user.user_metadata.avatar_url || `https://ui-avatars.com/api/?name=${user.email}&background=f97316&color=fff&size=128`} 
                  className="w-32 h-32 rounded-full border-4 border-primary shadow-xl object-cover transition-opacity group-hover:opacity-75"
                  alt="Avatar"
                />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                   <Camera className="text-white" size={32} />
                </div>
                {uploading ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded-full">
                    <Loader2 className="animate-spin text-white" size={24} />
                  </div>
                ) : (
                  <div className="absolute bottom-0 right-0 bg-emerald-500 text-white p-2 rounded-full border-4 border-white shadow-lg">
                    <User size={16} />
                  </div>
                )}
              </label>
            </div>
            <h2 className="text-2xl font-black text-gray-900 mb-1 truncate">
              @{user.email.split('@')[0]}
            </h2>
            <p className="text-sm text-gray-400 font-medium mb-8">{user.email}</p>

            <div className="space-y-2">
              <button 
                onClick={() => setActiveTab('saved')}
                className={`w-full flex items-center justify-between px-6 py-4 rounded-2xl font-bold transition-all ${
                  activeTab === 'saved' ? 'bg-orange-50 text-orange-600' : 'text-gray-500 hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Bookmark size={20} />
                  Salvas
                </div>
                <ChevronRight size={16} />
              </button>
              <button 
                onClick={() => setActiveTab('settings')}
                className={`w-full flex items-center justify-between px-6 py-4 rounded-2xl font-bold transition-all ${
                  activeTab === 'settings' ? 'bg-orange-50 text-orange-600' : 'text-gray-500 hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Settings size={20} />
                  Configurações
                </div>
                <ChevronRight size={16} />
              </button>
              <button 
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-6 py-4 rounded-2xl font-bold text-red-500 hover:bg-red-50 transition-all"
              >
                <LogOut size={20} />
                Sair da conta
              </button>
            </div>
          </div>

          <div className="bg-gray-900 rounded-[2.5rem] p-8 text-white">
            <h3 className="font-black text-lg mb-4 flex items-center gap-2">
              <ShoppingBag className="text-primary" />
              Estatísticas
            </h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-sm">Promoções salvas</span>
                <span className="font-black text-primary">{savedProducts.length}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-sm">Membro desde</span>
                <span className="font-black text-primary">Mar 2024</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Conteúdo Principal */}
        <main className="flex-grow">
          <AnimatePresence mode="wait">
            {activeTab === 'saved' ? (
              <motion.div
                key="saved"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <div className="flex items-center justify-between mb-8">
                  <h1 className="text-3xl font-black text-gray-900">Promoções Salvas</h1>
                  <span className="bg-gray-100 text-gray-500 px-4 py-1 rounded-full text-xs font-black">
                    {savedProducts.length} ITENS
                  </span>
                </div>

                {savedProducts.length > 0 ? (
                  <div className="space-y-6">
                    {savedProducts.map((product) => (
                      <ProductListCard key={product.id} product={product} />
                    ))}
                  </div>
                ) : (
                  <div className="bg-white rounded-[2.5rem] p-20 text-center border border-gray-100 border-dashed">
                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <Bookmark size={32} className="text-gray-300" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">Nenhuma promoção salva</h3>
                    <p className="text-gray-400 mb-8">As ofertas que você salvar aparecerão aqui.</p>
                    <a href="/" className="text-primary-dark font-black hover:underline">
                      Explorar promoções agora
                    </a>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="settings"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="bg-white rounded-[2.5rem] p-10 border border-gray-100 shadow-sm"
              >
                <h1 className="text-3xl font-black text-gray-900 mb-8">Configurações</h1>
                
                <div className="space-y-8">
                  <section>
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Perfil</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Nome de usuário</label>
                        <input 
                          type="text" 
                          defaultValue={user.email.split('@')[0]}
                          className="w-full h-14 px-6 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">E-mail</label>
                        <input 
                          type="email" 
                          defaultValue={user.email}
                          disabled
                          className="w-full h-14 px-6 bg-gray-100 border-2 border-gray-100 rounded-2xl text-gray-400 font-bold"
                        />
                      </div>
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Notificações</h3>
                    <div className="space-y-4">
                      <label className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl cursor-pointer">
                        <span className="font-bold text-gray-700">Receber alertas de novas ofertas</span>
                        <input type="checkbox" defaultChecked className="w-6 h-6 rounded border-gray-300 text-primary focus:ring-primary" />
                      </label>
                      <label className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl cursor-pointer">
                        <span className="font-bold text-gray-700">Receber novidades por e-mail</span>
                        <input
                          type="checkbox"
                          checked={newsletterOptIn}
                          onChange={(e) => setNewsletterOptIn(e.target.checked)}
                          className="w-6 h-6 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                      </label>
                    </div>
                  </section>

                  <button
                    onClick={handleSavePreferences}
                    disabled={savingPreferences}
                    className="bg-gray-900 text-white px-10 py-4 rounded-2xl font-black hover:bg-gray-800 transition-all disabled:opacity-60"
                  >
                    {savingPreferences ? 'Salvando...' : 'Salvar Altera��es'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}


