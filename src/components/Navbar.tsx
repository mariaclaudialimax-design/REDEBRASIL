import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { auth } from '@/src/lib/auth';
import { PRODUCT_CATEGORIES, getCategorySlug } from '@/src/lib/categories';
import {
  Menu,
  ChevronDown,
  Search,
  LayoutGrid,
  Tag,
  ArrowRight,
} from 'lucide-react';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onPlatformSelect?: (platform: string | null) => void;
  selectedPlatform?: string | null;
  searchQuery?: string;
}

export function Navbar({ onSearch, searchQuery = '' }: NavbarProps) {
  const [searchValue, setSearchValue] = useState('');
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(searchValue.trim());
      if (location.pathname !== '/') navigate('/');
    }
  };

  useEffect(() => {
    setSearchValue(searchQuery);
  }, [searchQuery]);

  return (
    <header className="w-full bg-[#2563eb] py-4 shadow-md">
      <div className="max-w-[1280px] mx-auto px-4 flex flex-col md:flex-row items-center gap-4 md:gap-8">
        
        {/* LOGO */}
        <Link to="/" className="shrink-0">
          <span className="text-2xl font-black text-white tracking-tighter uppercase">REDE BRASIL</span>
        </Link>

        {/* SEARCH BAR (Amazon/ML Style) */}
        <form onSubmit={handleSearchSubmit} className="flex-1 w-full flex items-center bg-white rounded-md overflow-hidden h-11">
          <input
            type="text"
            placeholder="O que você está procurando hoje?"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="flex-1 px-4 text-sm text-gray-800 outline-none placeholder:text-gray-400"
          />
          <button type="submit" className="w-12 h-full bg-[#f97316] text-white flex items-center justify-center hover:bg-[#ea580c] transition-colors">
            <Search size={20} />
          </button>
        </form>

        {/* NAVIGATION */}
        <div className="hidden lg:flex items-center gap-6">
          <Link to="/cupons" className="flex items-center gap-2 text-sm font-bold text-white hover:opacity-80">
            <Tag size={18} />
            Cupons
          </Link>
          <button 
             onClick={() => openWhatsappGroupDirect()}
             className="bg-white text-[#2563eb] px-4 py-2 rounded-md text-sm font-bold hover:bg-gray-100"
          >
            Grupo VIP
          </button>
        </div>
      </div>

      {/* CATEGORIES BAR */}
      <div className="hidden md:block bg-[#1d4ed8] mt-4 border-t border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 py-2 flex items-center gap-6 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 text-white text-xs font-bold cursor-pointer hover:opacity-80">
            <LayoutGrid size={14} />
            Categorias
            <ChevronDown size={12} />
          </div>
          {PRODUCT_CATEGORIES.slice(0, 8).map(cat => (
            <Link 
              key={cat} 
              to={`/categoria/${getCategorySlug(cat)}`} 
              className="text-white/80 hover:text-white text-xs font-medium whitespace-nowrap"
            >
              {cat}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
