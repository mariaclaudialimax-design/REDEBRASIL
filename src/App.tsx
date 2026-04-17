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
          {/* 📣 Barra Global WhatsApp (Suave Style) */}
          <div className="px-4 py-2 flex justify-center">
            <button
              type="button"
              onClick={() => {
                void openWhatsappGroupDirect();
              }}
              className="w-full max-w-[1440px] bg-emerald-500 text-white py-2 px-6 flex items-center justify-center gap-3 rounded-full relative z-[60] hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
            >
               <div className="flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-[10px] font-black uppercase shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> WhatsApp
               </div>
               <span className="min-w-0 text-xs md:text-sm font-bold text-white tracking-tight truncate">Receba ofertas e cupons no seu celular!</span>
               <div className="hidden sm:flex items-center gap-1 text-[10px] font-black uppercase tracking-widest bg-white text-emerald-600 px-3 py-1 rounded-full ml-2">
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
        <div className="fixed bottom-0 left-0 right-0 z-[45] lg:hidden mb-4 px-4 pointer-events-none">
           <div className="pointer-events-auto shadow-2xl rounded-2xl overflow-hidden bg-white/80 backdrop-blur-xl border border-white/20">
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
