import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import React, { Suspense, lazy } from 'react';
import type { ComponentType } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { Home } from './pages/Home';
import { CategoryPage } from './pages/CategoryPage';
import { ProductDetail } from './pages/ProductDetail';
import { Redirect } from './pages/Redirect';
import { useTrackingParams } from './hooks/useTrackingParams';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { MainLayout } from './components/MainLayout';
import { BannerRenderer } from './components/BannerRenderer';
import { HeroSlider } from './components/HeroSlider';
import { MobileNav } from './components/MobileNav';
import { useState, useEffect } from 'react';
import { getSettings, initAdvancedTracking, trackPageView } from './lib/tracking';
import { GroupsHub } from './pages/GroupsHub';
import { openWhatsappGroupDirect } from './lib/whatsappEntry';
import { ArrowRight } from 'lucide-react';

function lazyWithReload<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  key: string,
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (typeof window !== 'undefined') {
        const retryKey = `lazy-retry-${key}`;
        const alreadyRetried = sessionStorage.getItem(retryKey);
        if (!alreadyRetried) {
          sessionStorage.setItem(retryKey, '1');
          window.location.reload();
        }
      }
      throw error;
    }
  });
}

class RouteErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[RouteErrorBoundary] route render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center px-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <h2 className="text-lg font-semibold text-slate-900">Não foi possível carregar esta página</h2>
            <p className="mt-2 text-sm text-slate-500">Atualize a página para tentar novamente.</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const Coupons = lazyWithReload(() => import('./pages/Coupons').then((module) => ({ default: module.Coupons })), 'coupons');
const CouponDetail = lazyWithReload(() => import('./pages/CouponDetail').then((module) => ({ default: module.CouponDetail })), 'coupon-detail');
const Profile = lazyWithReload(() => import('./pages/Profile'), 'profile');
const AdminLogin = lazyWithReload(() => import('./pages/AdminLogin').then((module) => ({ default: module.AdminLogin })), 'admin-login');
const AdminDashboard = lazyWithReload(() => import('./pages/AdminDashboard').then((module) => ({ default: module.AdminDashboard })), 'admin-dashboard');
const TermsOfUse = lazyWithReload(() => import('./pages/legal/TermsOfUse').then((module) => ({ default: module.TermsOfUse })), 'terms');
const PrivacyPolicy = lazyWithReload(() => import('./pages/legal/PrivacyPolicy').then((module) => ({ default: module.PrivacyPolicy })), 'privacy');
const Disclaimer = lazyWithReload(() => import('./pages/legal/Disclaimer').then((module) => ({ default: module.Disclaimer })), 'disclaimer');
const Contact = lazyWithReload(() => import('./pages/Contact').then((module) => ({ default: module.Contact })), 'contact');

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppContent() {
  useTrackingParams();
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isDashboardRoute = location.pathname === '/admin/dashboard';
  const isGroupsRoute = location.pathname === '/grupos';
  const searchQuery = new URLSearchParams(location.search).get('search')?.trim() || '';

  const handleSearch = (query: string) => {
    const params = new URLSearchParams(location.search);
    const normalized = query.trim();

    if (normalized) {
      params.set('search', normalized);
    } else {
      params.delete('search');
    }

    const search = params.toString();
    navigate(
      {
        pathname: '/',
        search: search ? `?${search}` : '',
      },
      { replace: location.pathname === '/' }
    );
  };

  useEffect(() => {
    async function initTracking() {
      try {
        const settings = await getSettings();
        const pixelId = settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID;
        const gaId = settings?.ga_id || import.meta.env.VITE_GA4_MEASUREMENT_ID;
        const googleAdsId = settings?.gads_id || import.meta.env.VITE_GOOGLE_ADS_ID;
        const googleAdsLabel = settings?.gads_label || import.meta.env.VITE_GOOGLE_ADS_LABEL;

        if (gaId) {
          const scriptId = 'ga4-loader';
          const hasScript = document.getElementById(scriptId);
          if (!hasScript) {
            const script = document.createElement('script');
            script.id = scriptId;
            script.async = true;
            script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
            document.head.appendChild(script);
          }
        }

        await initAdvancedTracking({
          metaPixelId: pixelId,
          ga4MeasurementId: gaId,
          googleAdsId,
          googleAdsLabel,
        });
      } catch (err) {
        console.error('Tracking init error:', err);
      }
    }
    initTracking();
  }, []);

  // Track PageView on route change via centralized tracking
  useEffect(() => {
    if (!isAdminRoute) {
      trackPageView(location.pathname);
    }
  }, [location.pathname, isAdminRoute]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)]">
      {!isAdminRoute && !isGroupsRoute && (
        <>
          {/* 📣 Barra Global WhatsApp (Vibrant Premium Style) */}
          <div className="px-4 py-3 flex justify-center border-b border-slate-50 bg-white">
            <button
              type="button"
              onClick={() => {
                void openWhatsappGroupDirect();
              }}
              className="w-full max-w-[1280px] bg-gradient-to-r from-indigo-600 to-indigo-700 text-white py-2.5 px-6 flex items-center justify-center gap-4 rounded-lg relative z-10 hover:from-indigo-700 hover:to-indigo-800 transition-all shadow-xl shadow-indigo-600/20 active:scale-[0.98]"
            >
               <div className="flex items-center gap-2 bg-white/10 px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest shrink-0 border border-white/10">
                  WHATSAPP VIP
               </div>
               <span className="min-w-0 text-xs font-bold text-white tracking-wide truncate uppercase">Receba ofertas exclusivas em tempo real</span>
               <div className="hidden sm:flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest bg-white text-indigo-700 px-3 py-1 rounded ml-2 shadow-sm">
                  Participar <ArrowRight size={12} />
               </div>
            </button>
          </div>
          <Navbar 
            onSearch={handleSearch}
            onPlatformSelect={setSelectedPlatform}
            selectedPlatform={selectedPlatform}
            searchQuery={searchQuery}
          />
        </>
      )}

      <main className="flex-grow pb-20 lg:pb-0">
        <RouteErrorBoundary>
          <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-gray-300 font-bold">Carregando ofertas...</div>}>
            <Routes>
              <Route path="/" element={
                <MainLayout topContent={
                  <HeroSlider />
                } showSidebar={false}>
                  <Home 
                    searchQuery={searchQuery} 
                    selectedPlatform={selectedPlatform}
                    onPlatformSelect={setSelectedPlatform}
                  />
                </MainLayout>
              } />
              <Route path="/cupons" element={<MainLayout showSidebar={false}><Coupons /></MainLayout>} />
              <Route path="/cupons/:slug" element={<MainLayout showSidebar={false}><CouponDetail /></MainLayout>} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/admin" element={<AdminLogin />} />
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/termos-de-uso" element={<TermsOfUse />} />
              <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
              <Route path="/aviso-legal" element={<Disclaimer />} />
              <Route path="/contato" element={<MainLayout showSidebar={false}><Contact /></MainLayout>} />
              <Route path="/grupos" element={<GroupsHub />} />
              <Route path="/r/:id" element={<Redirect />} />
              <Route path="/categoria/:categorySlug" element={<MainLayout showSidebar={false}><CategoryPage /></MainLayout>} />
              <Route path="/:slug" element={<ProductDetail />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </main>

      {!isAdminRoute && !isGroupsRoute && (
        <div className="fixed bottom-0 left-0 right-0 z-[45] lg:hidden mb-2 px-2 pointer-events-none">
           <div className="pointer-events-auto shadow-2xl rounded-lg overflow-hidden bg-white border border-slate-100">
             <BannerRenderer position="mobile_bottom" className="aspect-[21/5] w-full" />
           </div>
        </div>
      )}

      {!isAdminRoute && !isGroupsRoute && <Footer />}
      {!isAdminRoute && !isGroupsRoute && <MobileNav />}
    </div>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <Router>
        <ScrollToTop />
        <AppContent />
      </Router>
    </HelmetProvider>
  );
}
