import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { 
  Save, X, Loader2, Settings as SettingsIcon,
  Globe, BarChart, Facebook, Target, MessageCircle, ShoppingBag
} from 'lucide-react';


export function SettingsTab() {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSettings();
  }, []);

  async function fetchSettings() {
    setLoading(true);
    const defaults = { 
      id: 'global', 
      meta_pixel_id: import.meta.env.VITE_META_PIXEL_ID || '', 
      meta_access_token: import.meta.env.VITE_META_ACCESS_TOKEN || '',
      meta_test_event_code: import.meta.env.VITE_META_TEST_EVENT_CODE || '',
      ga_id: import.meta.env.VITE_GA4_MEASUREMENT_ID || '', 
      ga_api_secret: import.meta.env.VITE_GA4_API_SECRET || '',
      gads_id: import.meta.env.VITE_GADS_ID || '', 
      gads_label: import.meta.env.VITE_GADS_LABEL || '',
      shopee_app_id: import.meta.env.VITE_SHOPEE_APP_ID || '',
      shopee_affiliate_id: import.meta.env.VITE_SHOPEE_AFFILIATE_ID || '',
      shopee_secret: import.meta.env.VITE_SHOPEE_SECRET || '',
      telegram_bot_token: import.meta.env.VITE_TELEGRAM_BOT_TOKEN || '',
      telegram_chat_id: import.meta.env.VITE_TELEGRAM_CHAT_ID || ''
    };

    try {
      const { data, error } = await supabase.from('settings').select('*').eq('id', 'global').single();
      
      const mergedSettings = { ...defaults };
      if (data) {
        // Only override default if the database has a non-empty value
        Object.keys(data).forEach(key => {
          if (data[key] !== null && data[key] !== undefined && data[key] !== '') {
            mergedSettings[key] = data[key];
          }
        });
      }
      setSettings(mergedSettings);
    } catch (err: any) {
      console.error('Fetch settings error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.from('settings').upsert(settings);
      if (error) throw error;
      alert('Configurações salvas!');
    } catch (err: any) {
      alert('Erro ao salvar: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  if (loading && !settings) return <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary" size={40} /></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <form onSubmit={handleSaveSettings} className="space-y-8 pb-20">
        {/* Meta Section */}
        <div className="bg-white p-8 rounded-[24px] border border-gray-100 shadow-sm space-y-6 relative overflow-hidden">
          <div className="flex items-center gap-3 text-gray-900 border-b border-gray-50 pb-6">
            <div className="p-2 bg-blue-50 rounded-xl text-blue-600">
               <Facebook size={20} />
            </div>
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800">Meta Tracking (Facebook)</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Meta Pixel ID</label>
              <input type="text" value={settings?.meta_pixel_id || ''}
                onChange={(e) => setSettings({ ...settings, meta_pixel_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="123456789" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Meta Test Event Code</label>
              <input type="text" value={settings?.meta_test_event_code || ''}
                onChange={(e) => setSettings({ ...settings, meta_test_event_code: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="TEST12345" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Meta Access Token (CAPI & Instagram)</label>
            <textarea rows={2} value={settings?.meta_access_token || ''}
              onChange={(e) => setSettings({ ...settings, meta_access_token: e.target.value })}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="EAAB..." />
            <p className="mt-2 text-[10px] text-gray-400 font-bold uppercase  leading-relaxed">
              * Necessário escopo `instagram_basic` e `instagram_content_publish` para automação.
            </p>
          </div>
        </div>

        {/* Shopee Section */}
        <div className="bg-white p-8 rounded-[24px] border border-gray-100 shadow-sm space-y-6 relative overflow-hidden">
          <div className="flex items-center gap-3 text-gray-900 border-b border-gray-50 pb-6">
            <div className="p-2 bg-orange-50 rounded-xl text-[#ee4d2d]">
               <ShoppingBag size={20} />
            </div>
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800">Shopee Affiliate Open API</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Shopee App ID</label>
              <input type="text" value={settings?.shopee_app_id || ''}
                onChange={(e) => setSettings({ ...settings, shopee_app_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: 123456789" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Shopee Affiliate ID</label>
              <input type="text" value={settings?.shopee_affiliate_id || ''}
                onChange={(e) => setSettings({ ...settings, shopee_affiliate_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: 1000000" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Shopee App Secret</label>
            <input type="password" value={settings?.shopee_secret || ''}
              onChange={(e) => setSettings({ ...settings, shopee_secret: e.target.value })}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" />
            <p className="mt-2 text-[10px] text-gray-400 font-bold uppercase ">
              * Mantenha seu Secret em segurança. Ele é usado para assinar as requisições.
            </p>
          </div>
        </div>

        {/* Telegram Section */}
        <div className="bg-white p-8 rounded-[24px] border border-gray-100 shadow-sm space-y-6 relative overflow-hidden">
          <div className="flex items-center gap-3 text-gray-900 border-b border-gray-50 pb-6">
             <div className="p-2 bg-blue-50 rounded-xl text-blue-500">
                <MessageCircle size={20} />
             </div>
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800">Telegram Bot</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Bot Token (@BotFather)</label>
              <input type="password" value={settings?.telegram_bot_token || ''}
                onChange={(e) => setSettings({ ...settings, telegram_bot_token: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="000000:AAAAA..." />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Chat ID (Grupo ou Canal)</label>
              <input type="text" value={settings?.telegram_chat_id || ''}
                onChange={(e) => setSettings({ ...settings, telegram_chat_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="@meucanal ou -100..." />
            </div>
          </div>
        </div>


        <div className="bg-white p-8 rounded-[24px] border border-gray-100 shadow-sm space-y-6 relative overflow-hidden">
          <div className="flex items-center gap-3 text-gray-900 border-b border-gray-50 pb-6">
            <div className="p-2 bg-orange-50 rounded-xl text-orange-500">
               <BarChart size={20} />
            </div>
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800">Google Analytics & Ads</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">GA4 Measurement ID</label>
              <input type="text" value={settings?.ga_id || ''}
                onChange={(e) => setSettings({ ...settings, ga_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="G-XXXXXXXX" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">GA4 API Secret</label>
              <input type="password" value={settings?.ga_api_secret || ''}
                onChange={(e) => setSettings({ ...settings, ga_api_secret: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Google Ads ID</label>
              <input type="text" value={settings?.gads_id || ''}
                onChange={(e) => setSettings({ ...settings, gads_id: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" placeholder="AW-123456" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Google Ads Label (Conversão)</label>
              <input type="text" value={settings?.gads_label || ''}
                onChange={(e) => setSettings({ ...settings, gads_label: e.target.value })}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-primary outline-none" />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-10">
          <button 
            type="submit" 
            disabled={loading} 
            className="group relative flex items-center gap-3 px-14 py-5 bg-primary text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-xl shadow-primary/25 disabled:opacity-50 overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:animate-shimmer" />
            {loading ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} className="group-hover:rotate-12 transition-transform" />}
            <span>{loading ? 'Salvando...' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
