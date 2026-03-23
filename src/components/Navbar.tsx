import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Product } from '@/src/types';
import { ShoppingBag, Search, Menu, X, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
}

export function Navbar({ onSearch, onPlatformSelect, selectedPlatform }: NavbarProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    async function fetchProducts() {
      const { data } = await supabase.from('products').select('platform');
      if (data) setProducts(data as Product[]);
    }
    fetchProducts();
  }, []);

  const availablePlatforms = useMemo(() => {
    const platforms = new Set(products.map(p => p.platform));
    return Array.from(platforms).sort();
  }, [products]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    if (onSearch) onSearch(query);
  };

  const handlePlatformClick = (platform: string | null) => {
    if (location.pathname !== '/') {
      navigate('/', { state: { platform } });
    } else if (onPlatformSelect) {
      onPlatformSelect(platform);
    }
    setIsMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        <Link to="/" onClick={() => handlePlatformClick(null)} className="flex items-center gap-2">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-yellow-100">
            <ShoppingBag className="text-gray-900" size={24} />
          </div>
          <span className="text-xl font-black text-gray-900 tracking-tighter uppercase">REDEBRASIL<span className="text-primary-dark">OFERTAS</span></span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8">
          <button 
            onClick={() => handlePlatformClick(null)}
            className={`font-bold transition-colors ${!selectedPlatform && location.pathname === '/' ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
          >
            Início
          </button>
          <Link 
            to="/cupons"
            className={`font-bold transition-colors ${location.pathname === '/cupons' ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
          >
            Cupons
          </Link>
          {availablePlatforms.map(platform => (
            <button
              key={platform}
              onClick={() => handlePlatformClick(platform)}
              className={`font-bold transition-colors ${selectedPlatform === platform ? 'text-primary-dark' : 'text-gray-500 hover:text-gray-900'}`}
            >
              {platform}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4">
          <div className="relative hidden lg:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Buscar ofertas..."
              value={searchQuery}
              onChange={handleSearch}
              className="pl-10 pr-4 py-2 bg-gray-100 border-none rounded-full text-sm focus:ring-2 focus:ring-primary outline-none w-64 transition-all"
            />
          </div>
          
          <button 
            onClick={() => setIsMenuOpen(true)}
            className="md:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>
      </div>

    </header>

    {/* Mobile Menu Overlay */}
    <AnimatePresence>
      {isMenuOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMenuOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60]"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 w-[80%] max-w-sm bg-white z-[70] shadow-2xl p-8 overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-12">
              <span className="text-xl font-black text-gray-900 tracking-tighter">MENU</span>
              <button onClick={() => setIsMenuOpen(false)} className="p-2 text-gray-400 hover:text-gray-900">
                <X size={24} />
              </button>
            </div>

            <div className="mb-8 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Buscar ofertas..."
                value={searchQuery}
                onChange={handleSearch}
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none"
              />
            </div>

            <nav className="space-y-4">
              <button
                onClick={() => handlePlatformClick(null)}
                className={`w-full flex items-center justify-between p-4 rounded-xl font-bold transition-all ${!selectedPlatform && location.pathname === '/' ? 'bg-primary text-gray-900' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
              >
                Início <ChevronRight size={18} />
              </button>
              <Link
                to="/cupons"
                onClick={() => setIsMenuOpen(false)}
                className={`w-full flex items-center justify-between p-4 rounded-xl font-bold transition-all ${location.pathname === '/cupons' ? 'bg-primary text-gray-900' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
              >
                Cupons <ChevronRight size={18} />
              </Link>
              {availablePlatforms.map(platform => (
                <button
                  key={platform}
                  onClick={() => handlePlatformClick(platform)}
                  className={`w-full flex items-center justify-between p-4 rounded-xl font-bold transition-all ${selectedPlatform === platform ? 'bg-primary text-gray-900' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
                >
                  {platform} <ChevronRight size={18} />
                </button>
              ))}
            </nav>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  </>
);
}
