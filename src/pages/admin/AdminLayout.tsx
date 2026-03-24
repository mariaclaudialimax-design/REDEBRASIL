import React from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { 
  LayoutDashboard, Tag, Users, Settings as SettingsIcon, 
  LogOut, Plus, ExternalLink, User, Menu, X, Shield, Zap,
  ShoppingBag, Globe, BarChart3, Image
} from 'lucide-react';


import { motion, AnimatePresence } from 'motion/react';

interface AdminLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: any;
}

export function AdminLayout({ children, activeTab, setActiveTab, user }: AdminLayoutProps) {
  const navigate = useNavigate();
  const menuItems = [
    { id: 'performance', label: 'Monitoramento', icon: BarChart3 },
    { id: 'products', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'shopee', label: 'Shopee Discovery', icon: ShoppingBag },
    { id: 'banners', label: 'Banners', icon: Image },
    { id: 'coupons', label: 'Cupons', icon: Tag },
    { id: 'users', label: 'Equipe', icon: Users },
    { id: 'settings', label: 'Sistema', icon: SettingsIcon },
  ];
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(!isMobile);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/admin');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex font-body relative overflow-x-hidden">
      {/* Sidebar Mobile Overlay */}
      <AnimatePresence>
        {isMobile && isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[55]"
          />
        )}
      </AnimatePresence>

      {/* Sidebar SaaS Style */}
      <motion.aside 
        initial={false}
        animate={{ 
          width: isSidebarOpen ? (isMobile ? 280 : 240) : (isMobile ? 0 : 80),
          x: isMobile && !isSidebarOpen ? -280 : 0
        }}
        className={`bg-gray-900 border-r border-white/5 flex flex-col fixed h-screen z-[60] shadow-sm overflow-hidden ${isMobile ? 'top-0 left-0' : ''}`}
      >
        <div className="p-6 border-b border-white/5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center font-bold text-gray-900 shrink-0">RB</div>
            <span className="text-white font-bold   text-lg whitespace-nowrap">REDEBRASIL</span>
          </div>
          {isMobile && (
            <button onClick={() => setIsSidebarOpen(false)} className="text-white/40 hover:text-white p-2">
               <X size={20} />
            </button>
          )}
        </div>

        <nav className="flex-grow p-4 space-y-2 mt-4 overflow-y-auto overflow-x-hidden">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                if (isMobile) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-md transition-all relative group ${
                activeTab === item.id
                  ? 'bg-white/10 text-primary'
                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon size={20} className="shrink-0" />
              <span className={`text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-opacity duration-300 ${!isSidebarOpen && !isMobile ? 'opacity-0 w-0' : 'opacity-100'}`}>
                {item.label}
              </span>
              {activeTab === item.id && (
                 <motion.div layoutId="activeInd" className="absolute left-0 w-1 h-6 bg-primary rounded-r-full shadow-[0_0_10px_#eab308]" />
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2 shrink-0">
          <button
            onClick={() => {
              const isConfirmed = window.confirm("Certeza que deseja visualizar o site?");
              if (isConfirmed) window.open('/', '_blank');
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-md text-gray-300 hover:bg-white/5 hover:text-white transition-all group"
          >
            <ExternalLink size={20} className="shrink-0" />
            <span className={`text-[11px] font-bold uppercase tracking-wider transition-opacity ${!isSidebarOpen && !isMobile ? 'opacity-0 w-0' : 'opacity-100'}`}>Ver Site</span>
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-md text-red-400 hover:bg-red-500/10 transition-all group"
          >
            <LogOut size={20} className="shrink-0" />
            <span className={`text-[11px] font-bold uppercase tracking-wider transition-opacity ${!isSidebarOpen && !isMobile ? 'opacity-0 w-0' : 'opacity-100'}`}>Sair</span>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className={`flex-grow transition-all duration-300 w-full min-w-0 ${isMobile ? 'ml-0' : (isSidebarOpen ? 'ml-[240px]' : 'ml-[80px]')}`}>
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 md:px-8 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-2 md:gap-4">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-gray-50 rounded-lg text-gray-400">
               {isMobile ? <Menu size={20} /> : (isSidebarOpen ? <X size={20} /> : <Menu size={20} />)}
            </button>
            <h1 className="text-[10px] md:text-sm font-bold text-gray-900 uppercase   truncate">{
              menuItems.find(m => m.id === activeTab)?.label
            }</h1>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
             <div className="text-right hidden sm:block">
                <div className="text-[10px] font-bold text-slate-800 leading-tight truncate max-w-[120px]">{user?.email || 'Admin'}</div>
                <div className="text-[9px] font-bold text-primary uppercase  ">Acesso Total</div>
             </div>
             <div className="w-8 h-8 md:w-10 md:h-10 bg-slate-100 rounded-lg md:rounded-md border border-slate-200 flex items-center justify-center text-slate-400 font-bold overflow-hidden shrink-0">
                {user?.user_metadata?.avatar_url ? <img src={user.user_metadata.avatar_url} className="w-full h-full object-cover" /> : <User size={20} />}
             </div>
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>

  );
}
