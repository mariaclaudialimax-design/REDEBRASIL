import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Suspense, lazy } from 'react';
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
import { LogOut, LayoutDashboard, ShoppingBag, MessageCircle } from 'lucide-react';
import { useState, useEffect } from 'react';
import { getSettings, initAdvancedTracking, trackPageView } from './lib/tracking';

const Coupons = lazy(() => import('./pages/Coupons').then((module) => ({ default: module.Coupons })));
const Profile = lazy(() => import('./pages/Profile'));
const AdminLogin = lazy(() => import('./pages/AdminLogin').then((module) => ({ default: module.AdminLogin })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const TermsOfUse = lazy(() => import('./pages/legal/TermsOfUse').then((module) => ({ default: module.TermsOfUse })));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy').then((module) => ({ default: module.PrivacyPolicy })));
const Disclaimer = lazy(() => import('./pages/legal/Disclaimer').then((module) => ({ default: module.Disclaimer })));
const Contact = lazy(() => import('./pages/Contact').then((module) => ({ default: module.Contact })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppContent() {
  useTrackingParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const location = useLocation();
  const isDashboardRoute = location.pathname === '/admin/dashboard';

  useEffect(() => {
    async function initTracking() {
      try {
        const settings = await getSettings();
        const pixelId = settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID;
        const gaId = settings?.ga_id || import.meta.env.VITE_GA4_MEASUREMENT_ID;

        if (window.fbq && pixelId) {
          initAdvancedTracking(pixelId);
          console.log('Pixel Initialized:', pixelId);
        }
        
        if (window.gtag && gaId) {
          window.gtag('config', gaId);
          console.log('GA4 Initialized:', gaId);
        }
      } catch (err) {
        console.error('Tracking init error:', err);
      }
    }
    initTracking();
  }, []);

  // Track PageView on route change via centralized tracking
  useEffect(() => {
    if (!isDashboardRoute) {
      trackPageView(location.pathname);
    }
  }, [location.pathname, isDashboardRoute]);

  return (
    <div className="min-h-screen flex flex-col">
      {!isDashboardRoute && (
        <>
          {/* 📣 Barra Global WhatsApp (Pelando Style) */}
          <a 
            href="https://chat.whatsapp.com/GimyoLUVSRC3mw0E0VIHmq" 
            target="_blank" 
            rel="noopener noreferrer"
            className="bg-[#1C1C1C] text-white py-3 md:py-3.5 px-4 flex items-center justify-center gap-3 md:gap-4 border-b border-white/5 relative z-[60] hover:bg-black transition-colors"
          >
             <div className="flex items-center gap-2 bg-[#25D366] px-2.5 py-1 rounded-lg text-[11px] md:text-xs font-black uppercase shrink-0">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> WhatsApp
              </div>
             <span className="text-xs md:text-sm font-bold text-white tracking-tight truncate">Ofertas e cupons no seu celular!</span>
             <span className="text-xs font-black text-[#60A5FA] hover:underline shrink-0 hidden sm:block uppercase tracking-widest ml-1">Entrar no Grupo</span>
          </a>
          <Navbar 
            onSearch={setSearchQuery} 
            onPlatformSelect={setSelectedPlatform}
            selectedPlatform={selectedPlatform}
          />
        </>
      )}

      <main className="flex-grow bg-[#F5F5F5]">
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-slate-400 font-bold">Carregando...</div>}>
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
            <Route path="/perfil" element={<Profile />} />
            <Route path="/admin" element={<AdminLogin />} />
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/termos-de-uso" element={<TermsOfUse />} />
            <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
            <Route path="/aviso-legal" element={<Disclaimer />} />
            <Route path="/contato" element={<MainLayout showSidebar={false}><Contact /></MainLayout>} />
            <Route path="/r/:id" element={<Redirect />} />
            <Route path="/categoria/:categorySlug" element={<MainLayout showSidebar={false}><CategoryPage /></MainLayout>} />
            <Route path="/:slug" element={<ProductDetail />} />
          </Routes>
        </Suspense>
      </main>

      {!isDashboardRoute && (
        <div className="fixed bottom-0 left-0 right-0 z-[45] lg:hidden mb-2 px-4 pointer-events-none">
           <div className="pointer-events-auto shadow-2xl rounded-2xl overflow-hidden bg-white/50 backdrop-blur-md">
             <BannerRenderer position="mobile_bottom" className="aspect-[21/5] w-full" />
           </div>
        </div>
      )}

      <Footer />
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
