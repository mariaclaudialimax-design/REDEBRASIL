import React from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import {
  BarChart3,
  ExternalLink,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  ShoppingBag,
  Sparkles,
  Tag,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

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
    { id: 'ai_keys', label: 'IA e Chaves', icon: Sparkles },
    { id: 'banners', label: 'Banners', icon: Image },
    { id: 'coupons', label: 'Cupons', icon: Tag },
    { id: 'users', label: 'Equipe', icon: Users },
    { id: 'settings', label: 'Sistema', icon: SettingsIcon },
  ];

  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(typeof window !== 'undefined' ? window.innerWidth < 1024 : false);
  const [isProfileOpen, setIsProfileOpen] = React.useState(false);

  React.useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      setIsSidebarOpen(!mobile);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    navigate('/admin');
  }

  return (
    <div className="min-h-screen bg-[#f7f7f7] flex relative overflow-x-hidden">
      <AnimatePresence>
        {isMobile && isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/35 z-[55]"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{ x: isSidebarOpen ? 0 : isMobile ? -280 : -240, opacity: 1 }}
        className={`${isMobile ? 'w-[280px]' : 'w-[240px]'} fixed top-0 z-[60] h-screen border-r border-[#e7e7e7] bg-white flex flex-col`}
      >
        <div className="h-16 px-5 border-b border-[#efefef] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-md bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">
              RB
            </div>
            <span className="text-sm font-semibold text-slate-900">RedeBrasil</span>
          </div>
          {isMobile && (
            <button onClick={() => setIsSidebarOpen(false)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
              <X size={16} className="mx-auto" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                if (isMobile) setIsSidebarOpen(false);
              }}
              className={`w-full rounded-md px-3 py-2.5 flex items-center gap-2.5 text-sm transition-colors ${
                activeTab === item.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-[#f5f5f5] hover:text-slate-900'
              }`}
            >
              <item.icon size={16} />
              <span className="font-semibold">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-[#efefef] space-y-1.5">
          <button
            onClick={() => window.open('/', '_blank')}
            className="w-full rounded-md px-3 py-2.5 flex items-center gap-2.5 text-sm text-slate-600 hover:bg-[#f5f5f5] hover:text-slate-900"
          >
            <ExternalLink size={16} />
            <span className="font-semibold">Ver site</span>
          </button>
          <button
            onClick={handleLogout}
            className="w-full rounded-md px-3 py-2.5 flex items-center gap-2.5 text-sm text-red-600 hover:bg-red-50"
          >
            <LogOut size={16} />
            <span className="font-semibold">Sair</span>
          </button>
        </div>
      </motion.aside>

      <main className={`flex flex-col flex-grow min-h-screen w-full transition-all duration-300 ${isSidebarOpen ? 'lg:pl-[240px]' : 'lg:pl-[80px]'}`}>
        <header className="h-16 bg-white border-b border-[#e7e7e7] sticky top-0 z-50 px-4 md:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="h-9 w-9 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
              <Menu size={16} className="mx-auto" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900">
              {menuItems.find((m) => m.id === activeTab)?.label}
            </h1>
          </div>

          <div className="relative">
            <button
              onClick={() => setIsProfileOpen((prev) => !prev)}
              className="h-9 w-9 rounded-md border border-[#e7e7e7] bg-[#f5f5f5] text-slate-500 overflow-hidden"
            >
              {user?.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} className="h-full w-full object-cover" />
              ) : (
                <User size={16} className="mx-auto" />
              )}
            </button>

            <AnimatePresence>
              {isProfileOpen && (
                <>
                  <div className="fixed inset-0 z-[45]" onClick={() => setIsProfileOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    className="absolute right-0 top-11 z-[60] w-52 rounded-lg border border-[#e7e7e7] bg-white p-1 shadow-sm"
                  >
                    <div className="px-3 py-2 border-b border-[#efefef]">
                      <div className="text-xs font-semibold text-slate-900 truncate">{user?.email || 'Administrador'}</div>
                      <div className="text-[10px] text-slate-500">Conta ativa</div>
                    </div>
                    <button
                      onClick={() => {
                        setActiveTab('profile');
                        setIsProfileOpen(false);
                      }}
                      className="w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-[#f5f5f5]"
                    >
                      Editar perfil
                    </button>
                    <button
                      onClick={handleLogout}
                      className="w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Sair
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        <div className="flex-1 p-4 md:p-6 w-full max-w-[1920px] mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="border-t border-[#e7e7e7] bg-white/70 backdrop-blur px-4 md:px-6 py-3">
          <div className="w-full max-w-[1920px] mx-auto flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-500">
            <span>Painel Rede Brasil Ofertas</span>
            <span>Ambiente administrativo</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
