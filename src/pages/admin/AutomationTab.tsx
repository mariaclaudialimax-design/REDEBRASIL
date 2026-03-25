import React, { useState, useEffect } from 'react';
import { 
  Instagram, MessageCircle, Zap, Settings as SettingsIcon, 
  Play, Pause, Clock, QrCode, Facebook, X, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '@/src/lib/supabase';

export function AutomationTab() {
  const [showQRModal, setShowQRModal] = useState(false);
  const [isConnectingMeta, setIsConnectingMeta] = useState(false);
  const [metaAppId, setMetaAppId] = useState('');
  const [automations, setAutomations] = useState([
    {
      id: 'instagram',
      title: 'Meta / Instagram',
      subtitle: 'Stories & Feed',
      description: 'Publicação automática de ofertas no Feed e Stories. Requer conta vinculada.',
      icon: Instagram,
      active: false,
      status: 'Aguardando Login',
      connected: false
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp Zap',
      subtitle: 'Disparos em Grupo',
      description: 'Envio automático de promoções para grupos via gateway externo.',
      icon: MessageCircle,
      active: false,
      status: 'Aguardando QR',
      connected: false
    },
    {
      id: 'telegram',
      title: 'Telegram Bot',
      subtitle: 'Canais & Grupos',
      description: 'Envio instantâneo para canais ilimitados via bot oficial.',
      icon: (props: any) => (
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      ),
      active: true,
      status: 'Via Bot API',
      connected: true
    }
  ]);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    const { data } = await supabase.from('settings').select('*').single();
    if (data?.meta_app_id) {
       setMetaAppId(data.meta_app_id);
       initMetaSDK(data.meta_app_id);
    }
  };

  const initMetaSDK = (appId: string) => {
    (window as any).fbAsyncInit = function() {
      (window as any).FB.init({
        appId      : appId,
        cookie     : true,
        xfbml      : true,
        version    : 'v19.0'
      });
    };

    if(!document.querySelector('script[src*="sdk.js"]')) {
        const script = document.createElement('script');
        script.src = "https://connect.facebook.net/pt_BR/sdk.js";
        script.async = true;
        script.defer = true;
        document.body.appendChild(script);
    }
  };

  const handleMetaLogin = () => {
    if(!metaAppId) {
        alert('Por favor, configure o Meta App ID na aba de Configurações primeiro.');
        return;
    }

    setIsConnectingMeta(true);
    (window as any).FB.login((response: any) => {
      if (response.authResponse) {
        const token = response.authResponse.accessToken;
        saveToken(token);
      } else {
        alert('Login cancelado ou não autorizado.');
        setIsConnectingMeta(false);
      }
    }, { scope: 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement' });
  };

  const saveToken = async (shortToken: string) => {
    try {
      // 1. Chamar nosso backend para trocar por um Long-Lived Token (60 dias)
      const res = await fetch('/api/meta-exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortToken })
      });
      const exchangeData = await res.json();
      
      if (exchangeData.error) throw new Error(exchangeData.error);
      const token = exchangeData.longLivedToken;

      // 2. Salvar no Supabase
      const { error } = await supabase
        .from('settings')
        .update({ meta_access_token: token })
        .eq('id', (await supabase.from('settings').select('id').single()).data?.id);

      if (error) throw error;

      setAutomations(prev => prev.map(a => a.id === 'instagram' ? { ...a, connected: true, status: 'Persistente (60 dias)' } : a));
      alert('Conectado com sucesso à Meta (Sessão de 60 dias)!');
    } catch (err: any) {
      console.error(err);
      alert('Erro ao persistir token: ' + (err.message || 'Verifique se o App Secret está correto nas variáveis do servidor.'));
    } finally {
      setIsConnectingMeta(false);
    }
  };


  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {automations.map((automation) => (
          <div key={automation.id} className="bg-white p-6 rounded-md border border-gray-100 shadow-sm hover:shadow-sm transition-all flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <div className={`p-3 rounded-md ${automation.id === 'instagram' ? 'bg-pink-50 text-pink-600' : 'bg-emerald-50 text-emerald-600'}`}>
                <automation.icon size={24} />
              </div>
              <div className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase  border ${
                automation.connected ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-100'
              }`}>
                {automation.connected ? 'Conectado' : 'Desconectado'}
              </div>
            </div>

            <div className="mb-6">
              <h3 className="text-lg font-bold text-slate-900 mb-1 leading-tight">{automation.title}</h3>
              <p className="text-[10px] font-bold text-primary uppercase tracking-[0.2em] mb-3">{automation.subtitle}</p>
              <p className="text-xs text-slate-500 leading-relaxed font-medium">{automation.description}</p>
            </div>

            <div className="mt-auto pt-4 border-t border-slate-50">
               <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1.5 underline decoration-primary decoration-2 underline-offset-4">
                    <Clock size={12} /> Status: {automation.status}
                  </span>
               </div>
               
               <div className="flex gap-2">
                  <button 
                    disabled={isConnectingMeta}
                    onClick={() => {
                        if(!automation.connected) {
                            if(automation.id === 'instagram') handleMetaLogin();
                            else setShowQRModal(true);
                        } else {
                            setAutomations(prev => prev.map(a => a.id === automation.id ? { ...a, active: !a.active } : a));
                        }
                    }}
                    className={`flex-grow py-3 rounded-md font-bold text-[10px] uppercase  flex items-center justify-center gap-2 transition-all ${
                        automation.connected 
                        ? (automation.active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-primary text-gray-900 hover:bg-primary-dark shadow-sm') 
                        : 'bg-slate-900 text-white hover:bg-slate-800 shadow-sm'
                    }`}
                  >
                    {isConnectingMeta ? <Loader2 className="animate-spin" size={16} /> : (
                        !automation.connected ? (
                            automation.id === 'instagram' ? <><Facebook size={16} /> Login Meta</> : <><QrCode size={16} /> QR Code</>
                        ) : (
                            automation.active ? <><Pause size={16} /> Pausar</> : <><Play size={16} /> Ativar</>
                        )
                    )}
                  </button>
                  <button className="p-3 bg-slate-50 text-slate-300 rounded-md hover:bg-slate-100 transition-colors border border-slate-100">
                    <SettingsIcon size={18} />
                  </button>
               </div>
            </div>
          </div>
        ))}
      </div>

      {/* Info Banner SaaS Style */}
      <div className="bg-slate-900 p-6 rounded-md text-white relative overflow-hidden flex items-center gap-6 border border-white/5">
         <div className="bg-primary/20 p-4 rounded-md text-primary border border-primary/20 shrink-0">
            <Zap size={24} className="animate-pulse " />
         </div>
         <div className="flex-grow">
            <h4 className="text-xs font-bold uppercase  text-primary mb-1">Integração de Escala</h4>
            <p className="text-[11px] text-white/60 font-medium leading-relaxed max-w-xl">
               Combine as APIs da Shopee com seus grupos do WhatsApp para automação total. 
               Identificamos novidades, geramos o seu link e disparamos o post tudo em 1 segundo.
            </p>
         </div>
         <button className="px-6 py-2.5 bg-white text-slate-900 rounded-md font-bold text-[9px] uppercase  hover:bg-primary transition-all whitespace-nowrap shadow-sm">
            Gerenciar Destinos
         </button>
      </div>

      {/* QR Modal Compacto */}
      <AnimatePresence>
        {showQRModal && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-md p-8 max-w-sm w-full text-center relative border border-white/20 shadow-sm"
            >
               <button onClick={() => setShowQRModal(false)} className="absolute top-4 right-4 text-slate-300 hover:text-slate-900"><X size={20}/></button>
               <h3 className="text-lg font-bold text-slate-900 mb-2">Conectar Instância</h3>
               <p className="text-[11px] text-slate-400 font-medium mb-6">Mantenha seu aparelho conectado à internet.</p>
               
               <div className="bg-slate-50 p-4 rounded-md inline-block mb-6 border border-slate-100 shadow-inner">
                  <QrCode size={160} className="text-slate-800 opacity-80" />
               </div>

               <button 
                 onClick={() => {
                   setAutomations(prev => prev.map(a => a.id === 'whatsapp' ? { ...a, connected: true, status: 'Ativo via Gateway' } : a));
                   setShowQRModal(false);
                 }}
                 className="w-full bg-primary text-gray-900 py-3.5 rounded-md font-bold text-[10px] uppercase  shadow-sm border-blue-500 shadow-blue-100 hover:bg-primary-dark transition-all"
               >
                 Confirmar Conexão
               </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
