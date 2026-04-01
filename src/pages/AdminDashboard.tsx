import React, { useEffect, useState } from 'react';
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
import { EmailAudienceTab } from './admin/EmailAudienceTab';
import { WhatsAppGroupsTab } from './admin/WhatsAppGroupsTab';

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('performance');
  const [tabRenderKey, setTabRenderKey] = useState(0);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [importProduct, setImportProduct] = useState<any>(null);
  const navigate = useNavigate();

  function handleSetActiveTab(tab: string) {
    setActiveTab(tab);
    setTabRenderKey((prev) => prev + 1);
  }

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (!mounted) return;
      if (error || !session) {
        navigate('/admin');
        return;
      }
      await loadProfile(session);
      if (mounted) setLoading(false);
    };
    void initialize();

    // Keep callback synchronous to avoid auth lockups after idle periods.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate('/admin');
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        void loadProfile(session).finally(() => {
          if (mounted) setLoading(false);
        });
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [navigate]);

  async function loadProfile(session: any) {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (error) {
        console.warn('Erro ao carregar perfil:', error);
      }
      setUser({ ...session.user, user_metadata: { ...session.user.user_metadata, ...profile } });
    } catch (err) {
      console.warn('Excecao ao carregar perfil:', err);
      setUser(session.user);
    }
  }

  const handleShopeeImport = (product: any) => {
    setImportProduct(product);
    handleSetActiveTab('products');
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
    <AdminLayout activeTab={activeTab} setActiveTab={handleSetActiveTab} user={user}>
      {activeTab === 'performance' && <PerformanceTab key={`performance-${tabRenderKey}`} />}

      {activeTab === 'products' && (
        <ProductsTab
          key={`products-${tabRenderKey}`}
          importData={importProduct}
          onImportHandled={() => setImportProduct(null)}
        />
      )}

      {activeTab === 'shopee' && <ShopeeDiscovery key={`shopee-${tabRenderKey}`} onImport={handleShopeeImport} />}
      {activeTab === 'banners' && <BannersTab key={`banners-${tabRenderKey}`} />}
      {activeTab === 'coupons' && <CouponsTab key={`coupons-${tabRenderKey}`} />}
      {activeTab === 'email' && <EmailAudienceTab key={`email-${tabRenderKey}`} />}
      {activeTab === 'whatsapp' && <WhatsAppGroupsTab key={`whatsapp-${tabRenderKey}`} />}
      {activeTab === 'automation' && <AutomationTab key={`automation-${tabRenderKey}`} />}
      {activeTab === 'ai_keys' && <AIKeysTab key={`ai_keys-${tabRenderKey}`} />}
      {activeTab === 'users' && <UsersTab key={`users-${tabRenderKey}`} currentUser={user} />}
      {activeTab === 'profile' && <UsersTab key={`profile-${tabRenderKey}`} currentUser={user} selfOnly={true} />}
      {activeTab === 'settings' && <SettingsTab key={`settings-${tabRenderKey}`} />}
    </AdminLayout>
  );
}
