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
import { useState } from 'react';

function AppContent() {
  useTrackingParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const location = useLocation();
  const isDashboardRoute = location.pathname === '/admin/dashboard';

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
            <Home 
              searchQuery={searchQuery} 
              selectedPlatform={selectedPlatform}
              onPlatformSelect={setSelectedPlatform}
            />
          } />
          <Route path="/produto/:slug" element={<ProductDetail />} />
          <Route path="/cupons" element={<Coupons />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/termos-de-uso" element={<TermsOfUse />} />
          <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
          <Route path="/aviso-legal" element={<Disclaimer />} />
        </Routes>
      </main>

      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <Router>
        <AppContent />
      </Router>
    </HelmetProvider>
  );
}
