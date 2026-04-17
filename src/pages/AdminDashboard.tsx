import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '@/src/lib/auth';
import { Loader2 } from 'lucide-react';
import { AdminLayout } from './admin/AdminLayout';
const ProductsTab = lazy(() => import('./admin/ProductsTab').then((m) => ({ default: m.ProductsTab })));
const CouponsTab = lazy(() => import('./admin/CouponsTab').then((m) => ({ default: m.CouponsTab })));
const UsersTab = lazy(() => import('./admin/UsersTab').then((m) => ({ default: m.UsersTab })));
const SettingsTab = lazy(() => import('./admin/SettingsTab').then((m) => ({ default: m.SettingsTab })));
const AutomationTab = lazy(() => import('./admin/AutomationTab').then((m) => ({ default: m.AutomationTab })));
const ShopeeDiscovery = lazy(() => import('./admin/ShopeeDiscovery').then((m) => ({ default: m.ShopeeDiscovery })));
const PerformanceTab = lazy(() => import('./admin/PerformanceTab').then((m) => ({ default: m.PerformanceTab })));
const BannersTab = lazy(() => import('./admin/BannersTab').then((m) => ({ default: m.BannersTab })));
const AIKeysTab = lazy(() => import('./admin/AIKeysTab').then((m) => ({ default: m.AIKeysTab })));
const EmailAudienceTab = lazy(() => import('./admin/EmailAudienceTab').then((m) => ({ default: m.EmailAudienceTab })));
const WhatsAppGroupsTab = lazy(() => import('./admin/WhatsAppGroupsTab').then((m) => ({ default: m.WhatsAppGroupsTab })));
const DispatchTab = lazy(() => import('./admin/DispatchTab').then((m) => ({ default: m.DispatchTab })));
const SeoGrowthTab = lazy(() => import('./admin/SeoGrowthTab').then((m) => ({ default: m.SeoGrowthTab })));

const ADMIN_TAB_KEY = 'rb_admin_active_tab';
const DEFAULT_ADMIN_TAB = 'performance';

function getInitialAdminTab() {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_TAB;
  const saved = String(localStorage.getItem(ADMIN_TAB_KEY) || '').trim();
  return saved || DEFAULT_ADMIN_TAB;
}

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState(getInitialAdminTab);
  const [tabRenderKey, setTabRenderKey] = useState(0);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [importProduct, setImportProduct] = useState<any>(null);
  const navigate = useNavigate();

  function handleSetActiveTab(tab: string) {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      localStorage.setItem(ADMIN_TAB_KEY, tab);
    }
    setTabRenderKey((prev) => prev + 1);
  }

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      const { data: { session }, error } = await auth.getSession();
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
    const { data: { subscription } } = auth.onAuthStateChange((event: string, session: any) => {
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
      const accessToken = String(session?.access_token || session?.user?.access_token || '').trim();
      if (!accessToken) throw new Error('Sessao sem token');
      const res = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) throw new Error('Failed to load profile');
      const payload = await res.json();
      const merged = payload?.user ? { ...session.user, ...payload.user } : session.user;
      setUser(merged);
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

  const tabFallback = (
    <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-6 text-slate-500">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Carregando módulo...
    </div>
  );

  return (
    <AdminLayout activeTab={activeTab} setActiveTab={handleSetActiveTab} user={user}>
      {activeTab === 'performance' && (
        <Suspense fallback={tabFallback}>
          <PerformanceTab key={`performance-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'seo_growth' && (
        <Suspense fallback={tabFallback}>
          <SeoGrowthTab key={`seo_growth-${tabRenderKey}`} />
        </Suspense>
      )}

      {activeTab === 'products' && (
        <Suspense fallback={tabFallback}>
          <ProductsTab
            key={`products-${tabRenderKey}`}
            importData={importProduct}
            onImportHandled={() => setImportProduct(null)}
          />
        </Suspense>
      )}

      {activeTab === 'shopee' && (
        <Suspense fallback={tabFallback}>
          <ShopeeDiscovery key={`shopee-${tabRenderKey}`} onImport={handleShopeeImport} />
        </Suspense>
      )}
      {activeTab === 'banners' && (
        <Suspense fallback={tabFallback}>
          <BannersTab key={`banners-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'coupons' && (
        <Suspense fallback={tabFallback}>
          <CouponsTab key={`coupons-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'email' && (
        <Suspense fallback={tabFallback}>
          <EmailAudienceTab key={`email-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'whatsapp' && (
        <Suspense fallback={tabFallback}>
          <WhatsAppGroupsTab key={`whatsapp-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'dispatch' && (
        <Suspense fallback={tabFallback}>
          <DispatchTab key={`dispatch-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'automation' && (
        <Suspense fallback={tabFallback}>
          <AutomationTab key={`automation-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'ai_keys' && (
        <Suspense fallback={tabFallback}>
          <AIKeysTab key={`ai_keys-${tabRenderKey}`} />
        </Suspense>
      )}
      {activeTab === 'users' && (
        <Suspense fallback={tabFallback}>
          <UsersTab key={`users-${tabRenderKey}`} currentUser={user} />
        </Suspense>
      )}
      {activeTab === 'profile' && (
        <Suspense fallback={tabFallback}>
          <UsersTab key={`profile-${tabRenderKey}`} currentUser={user} selfOnly={true} />
        </Suspense>
      )}
      {activeTab === 'settings' && (
        <Suspense fallback={tabFallback}>
          <SettingsTab key={`settings-${tabRenderKey}`} />
        </Suspense>
      )}
    </AdminLayout>
  );
}
