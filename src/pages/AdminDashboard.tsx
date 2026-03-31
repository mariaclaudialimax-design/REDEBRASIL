import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Loader2 } from 'lucide-react';
import { AdminLayout } from './admin/AdminLayout';
import { ProductsTab } from './admin/ProductsTab';
import { CouponsTab } from './admin/CouponsTab';
import { UsersTab } from './admin/UsersTab';
import { SettingsTab } from './admin/SettingsTab';
import { AutomationTab } from './admin/AutomationTab';
import { ShopeeDiscovery } from './admin/ShopeeDiscovery';
import { PerformanceTab } from './admin/PerformanceTab';
import { BannersTab } from './admin/BannersTab';
import { AIKeysTab } from './admin/AIKeysTab';

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('performance');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [importProduct, setImportProduct] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Inicializa com a sessão já existente (sem flash de loading)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        navigate('/admin');
        return;
      }
      await loadProfile(session);
      setLoading(false);
    });

    // Ouve qualquer mudança de sessão (logout, refresh, expiração)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate('/admin');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        await loadProfile(session);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(async () => {
      await supabase.auth.refreshSession().catch(() => null);
    }, 4 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  async function loadProfile(session: any) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();
    setUser({ ...session.user, user_metadata: { ...session.user.user_metadata, ...profile } });
  }


  const handleShopeeImport = (product: any) => {
    setImportProduct(product);
    setActiveTab('products');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 bg-gray-50">
        <Loader2 className="animate-spin text-primary" size={48} />
        <p className="text-gray-500 font-medium animate-pulse">Carregando painel...</p>
      </div>
    );
  }

  return (
    <AdminLayout activeTab={activeTab} setActiveTab={setActiveTab} user={user}>
      {activeTab === 'performance' && <PerformanceTab />}
      
      {activeTab === 'products' && (
        <ProductsTab 
          importData={importProduct} 
          onImportHandled={() => setImportProduct(null)} 
        />
      )}
      
      {activeTab === 'shopee' && <ShopeeDiscovery onImport={handleShopeeImport} />}
      
      {activeTab === 'banners' && <BannersTab />}
      {activeTab === 'coupons' && <CouponsTab />}
      {activeTab === 'automation' && <AutomationTab />}
      {activeTab === 'ai_keys' && <AIKeysTab />}
      {activeTab === 'users' && <UsersTab currentUser={user} />}
      {activeTab === 'profile' && <UsersTab currentUser={user} selfOnly={true} />}
      {activeTab === 'settings' && <SettingsTab />}
    </AdminLayout>
  );
}
