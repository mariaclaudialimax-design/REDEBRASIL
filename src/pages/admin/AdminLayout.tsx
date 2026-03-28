import React from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { 
  LayoutDashboard, Tag, Users, Settings as SettingsIcon, 
  LogOut, Plus, ExternalLink, User, Menu, X, Shield, Zap,
  ShoppingBag, Globe, BarChart3, Image, Sparkles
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
    { id: 'products', label: 'Produtos', icon: LayoutDashboard },
    { id: 'shopee', label: 'Shopee Discovery', icon: ShoppingBag },
    { id: 'automation', label: 'Automação Bot', icon: Zap },
    { id: 'ai_keys', label: 'IA & Chaves', icon: Sparkles },
    { id: 'banners', label: 'Banners', icon: Image },
    { id: 'coupons', label: 'Cupons', icon: Tag },
    { id: 'users', label: 'Equipe', icon: Users },
    { id: 'settings', label: 'Sistema', icon: SettingsIcon },
  ];
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(typeof window !== 'undefined' ? window.innerWidth < 1024 : false);
  
  // Re-evaluate on mount and resize
  React.useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile && window.innerWidth >= 1024) {
        setIsSidebarOpen(true);
      } else if (mobile) {
        setIsSidebarOpen(false);
      }
    };

    handleResize(); // Initial check
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [isProfileOpen, setIsProfileOpen] = React.useState(false);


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
          x: isSidebarOpen ? 0 : (isMobile ? -280 : -240),
          opacity: 1
        }}
        className={`bg-gray-900 border-r border-white/5 flex flex-col fixed h-screen z-[60] shadow-sm overflow-hidden top-0 transition-opacity
          ${isMobile ? 'w-[280px]' : 'w-[240px]'}`}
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
              <span className={`text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-opacity duration-300 ${!isSidebarOpen ? 'opacity-0 w-0' : 'opacity-100'}`}>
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
      <main className={`flex-grow min-h-screen w-full min-w-0 transition-all duration-300 ${isSidebarOpen ? 'lg:pl-[240px]' : 'lg:pl-[80px]'}`}>
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 md:px-8 sticky top-0 z-50 shadow-sm">
          <div className="flex items-center gap-2 md:gap-4">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-gray-50 rounded-lg text-gray-400">
               <Menu size={20} />
            </button>
            <h1 className="text-xs md:text-sm font-bold text-gray-900 uppercase truncate font-accent tracking-tighter">{
              menuItems.find(m => m.id === activeTab)?.label
            }</h1>
          </div>

          <div className="flex items-center gap-2 md:gap-4 relative group">
             <div className="text-right hidden sm:block">
                <div className="text-[10px] font-bold text-slate-800 leading-tight truncate max-w-[120px]">{user?.email || 'Admin'}</div>
                <div className="text-[9px] font-bold text-primary uppercase  ">Acesso Total</div>
             </div>
             
             <button 
               onClick={() => setIsProfileOpen(!isProfileOpen)}
               className="w-8 h-8 md:w-10 md:h-10 bg-slate-100 rounded-lg md:rounded-md border border-slate-200 flex items-center justify-center text-slate-400 font-bold overflow-hidden shrink-0 hover:bg-slate-200 transition-colors"
             >
                {user?.user_metadata?.avatar_url ? <img src={user.user_metadata.avatar_url} className="w-full h-full object-cover" /> : <User size={20} />}
             </button>

             <AnimatePresence>
               {isProfileOpen && (
                 <>
                   <div className="fixed inset-0 z-[45]" onClick={() => setIsProfileOpen(false)} />
                   <motion.div 
                     initial={{ opacity: 0, scale: 0.95, y: 10 }}
                     animate={{ opacity: 1, scale: 1, y: 0 }}
                     exit={{ opacity: 0, scale: 0.95, y: 10 }}
                     className="absolute right-0 top-12 md:top-14 w-48 bg-white rounded-lg shadow-xl border border-gray-100 py-2 z-[50]"
                   >
                     <div className="px-4 py-2 border-b border-gray-50">
                        <div className="text-[10px] font-bold text-slate-800 leading-tight truncate">{user?.user_metadata?.full_name || user?.email || 'Administrador'}</div>
                        <div className="text-[9px] font-bold text-primary uppercase">Acesso Total</div>
                     </div>
                     <button 
                       onClick={() => {
                         setActiveTab('profile');
                         setIsProfileOpen(false);
                       }}
                       className="w-full flex items-center gap-2 px-4 py-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                     >
                        <User size={14} className="text-gray-400" /> Editar Perfil
                     </button>
                     <button 
                       onClick={handleLogout}
                       className="w-full flex items-center gap-2 px-4 py-3 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors border-t border-gray-50"
                     >
                        <LogOut size={14} /> Sair da conta
                     </button>
                   </motion.div>
                 </>
               )}
             </AnimatePresence>
          </div>
        </header>

        <div className="p-4 md:p-8 w-full max-w-[1920px] mx-auto overflow-x-hidden">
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
