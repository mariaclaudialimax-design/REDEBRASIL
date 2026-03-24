import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { Home } from './pages/Home';
import { ProductDetail } from './pages/ProductDetail';
import { Coupons } from './pages/Coupons';
import Profile from './pages/Profile';
import { AdminLogin } from './pages/AdminLogin';
import { AdminDashboard } from './pages/AdminDashboard';
import { TermsOfUse } from './pages/legal/TermsOfUse';
import { PrivacyPolicy } from './pages/legal/PrivacyPolicy';
import { Disclaimer } from './pages/legal/Disclaimer';
import { useTrackingParams } from './hooks/useTrackingParams';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { MainLayout } from './components/MainLayout';
import { BannerRenderer } from './components/BannerRenderer';
import { useState, useEffect } from 'react';
import { getSettings } from './lib/tracking';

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
          // Initialize tracking properly via lib function
          import('./lib/tracking').then(({ initAdvancedTracking }) => {
            initAdvancedTracking(pixelId);
          });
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
      import('./lib/tracking').then(({ trackPageView }) => {
        trackPageView(location.pathname);
      });
    }
  }, [location.pathname, isDashboardRoute]);

  return (
    <div className="min-h-screen flex flex-col">
      {!isDashboardRoute && (
        <Navbar 
          onSearch={setSearchQuery} 
          onPlatformSelect={setSelectedPlatform}
          selectedPlatform={selectedPlatform}
        />
      )}

      <main className="flex-grow">
        <Routes>
          <Route path="/" element={
            <MainLayout topContent={
              <BannerRenderer position="home_top" className="aspect-[21/9] md:aspect-[5/1] lg:aspect-[6/1] rounded-[2rem]" />
            }>
              <Home 
                searchQuery={searchQuery} 
                selectedPlatform={selectedPlatform}
                onPlatformSelect={setSelectedPlatform}
              />
            </MainLayout>
          } />
          <Route path="/cupons" element={<MainLayout><Coupons /></MainLayout>} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/termos-de-uso" element={<TermsOfUse />} />
          <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
          <Route path="/aviso-legal" element={<Disclaimer />} />
          <Route path="/:slug" element={<ProductDetail />} />
        </Routes>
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
