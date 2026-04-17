import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';

async function fetchAdminApi(pathAndQuery: string, options: RequestInit = {}) {
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const cloudflareUrl = `/api${normalizedPath}`;

  const session = JSON.parse(localStorage.getItem('cf-worker-auth') || 'null');
  const accessToken = session?.access_token || '';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as any || {})
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(cloudflareUrl, { 
    ...options,
    headers,
    cache: 'no-store'
  });
  
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload?.success !== false) {
    return payload;
  }
  
  throw new Error(payload?.error || `Falha em ${normalizedPath} (HTTP ${response.status}).`);
}

export function SettingsTab() {
  const [settings, setSettings] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  async function fetchSettings() {
    setLoading(true);
    try {
      const payload = await fetchAdminApi('/admin-settings');
      setSettings(payload.data || { id: 'global' });
    } catch (err) {
      console.error('fetch settings error', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await fetchAdminApi('/admin-settings', {
        method: 'POST',
        body: JSON.stringify(settings),
      });
      alert('Configurações salvas no D1.');
    } catch (err: any) {
      alert('Erro ao salvar: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  function updateField(key: string, value: string) {
    setSettings((prev: any) => ({ ...(prev || {}), [key]: value }));
  }

  if (loading && !settings) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="animate-spin text-blue-600" size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 uppercase">Configurações D1 Edge</h2>
          <p className="text-xs text-slate-500">Métricas, Tokens e Integrações nativas</p>
        </div>
        <button onClick={handleSaveSettings} disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition-all">
          {saving ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />} {saving ? 'SALVANDO...' : 'SALVAR NO D1'}
        </button>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6 pb-20">
        <section className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
             <div className="w-1.5 h-4 bg-blue-600 rounded-full"></div>
             <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Meta & Facebook</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Pixel ID" value={settings?.meta_pixel_id || ''} onChange={(v) => updateField('meta_pixel_id', v)} />
            <Field label="Test Event Code" value={settings?.meta_test_event_code || ''} onChange={(v) => updateField('meta_test_event_code', v)} />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Conversions API Token</label>
            <textarea rows={3} value={settings?.meta_access_token || ''} onChange={(v) => updateField('meta_access_token', v.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:border-blue-500 transition-all" />
          </div>
        </section>

        <section className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
             <div className="w-1.5 h-4 bg-orange-600 rounded-full"></div>
             <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Shopee & Afiliados</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="App ID" value={settings?.shopee_app_id || ''} onChange={(v) => updateField('shopee_app_id', v)} />
            <Field label="Affiliate ID" value={settings?.shopee_affiliate_id || ''} onChange={(v) => updateField('shopee_affiliate_id', v)} />
            <Field label="App Secret" type="password" value={settings?.shopee_secret || ''} onChange={(v) => updateField('shopee_secret', v)} />
          </div>
        </section>

        <section className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
             <div className="w-1.5 h-4 bg-indigo-600 rounded-full"></div>
             <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Telegram Bot</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Bot Token" type="password" value={settings?.telegram_bot_token || ''} onChange={(v) => updateField('telegram_bot_token', v)} />
            <Field label="Main Chat ID" value={settings?.telegram_chat_id || ''} onChange={(v) => updateField('telegram_chat_id', v)} />
          </div>
        </section>

        <section className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
             <div className="w-1.5 h-4 bg-emerald-600 rounded-full"></div>
             <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Google Analytics & Ads</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="GA4 Measurement ID" value={settings?.ga_id || ''} onChange={(v) => updateField('ga_id', v)} />
            <Field label="Ads Label" value={settings?.gads_label || ''} onChange={(v) => updateField('gads_label', v)} />
          </div>
        </section>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }: any) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:border-blue-500 transition-all" />
    </div>
  );
}
