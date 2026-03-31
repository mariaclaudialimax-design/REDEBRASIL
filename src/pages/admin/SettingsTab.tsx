import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Loader2, Save } from 'lucide-react';

type SettingsState = Record<string, any>;

export function SettingsTab() {
  const [settings, setSettings] = useState<SettingsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
      telegram_chat_id: import.meta.env.VITE_TELEGRAM_CHAT_ID || '',
    };

    try {
      const { data } = await supabase.from('settings').select('*').eq('id', 'global').single();
      const merged = { ...defaults };
      if (data) {
        Object.keys(data).forEach((key) => {
          if (data[key] !== null && data[key] !== undefined && data[key] !== '') merged[key] = data[key];
        });
      }
      setSettings(merged);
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
      const { error } = await supabase.from('settings').upsert(settings);
      if (error) throw error;
      alert('Configurações salvas.');
    } catch (err: any) {
      alert('Erro ao salvar: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  function updateField(key: string, value: string) {
    setSettings((prev) => ({ ...(prev || {}), [key]: value }));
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
      <div className="ui-card p-4">
        <h2 className="text-lg font-semibold text-slate-900">Configurações de integração</h2>
        <p className="text-xs text-slate-500">Meta, Shopee, Telegram e Google</p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-4 pb-20">
        <section className="ui-card p-4 md:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Meta</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Meta Pixel ID" value={settings?.meta_pixel_id || ''} onChange={(v) => updateField('meta_pixel_id', v)} />
            <Field
              label="Meta Test Event Code"
              value={settings?.meta_test_event_code || ''}
              onChange={(v) => updateField('meta_test_event_code', v)}
            />
          </div>
          <TextareaField
            label="Meta Access Token"
            value={settings?.meta_access_token || ''}
            onChange={(v) => updateField('meta_access_token', v)}
            placeholder="EAAB..."
          />
        </section>

        <section className="ui-card p-4 md:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Shopee Affiliate</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Shopee App ID" value={settings?.shopee_app_id || ''} onChange={(v) => updateField('shopee_app_id', v)} />
            <Field
              label="Shopee Affiliate ID"
              value={settings?.shopee_affiliate_id || ''}
              onChange={(v) => updateField('shopee_affiliate_id', v)}
            />
          </div>
          <Field
            label="Shopee App Secret"
            type="password"
            value={settings?.shopee_secret || ''}
            onChange={(v) => updateField('shopee_secret', v)}
          />
        </section>

        <section className="ui-card p-4 md:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Telegram</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field
              label="Bot Token"
              type="password"
              value={settings?.telegram_bot_token || ''}
              onChange={(v) => updateField('telegram_bot_token', v)}
            />
            <Field label="Chat ID" value={settings?.telegram_chat_id || ''} onChange={(v) => updateField('telegram_chat_id', v)} />
          </div>
        </section>

        <section className="ui-card p-4 md:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Google Analytics e Ads</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="GA4 Measurement ID" value={settings?.ga_id || ''} onChange={(v) => updateField('ga_id', v)} />
            <Field
              label="GA4 API Secret"
              type="password"
              value={settings?.ga_api_secret || ''}
              onChange={(v) => updateField('ga_api_secret', v)}
            />
            <Field label="Google Ads ID" value={settings?.gads_id || ''} onChange={(v) => updateField('gads_id', v)} />
            <Field label="Google Ads Label" value={settings?.gads_label || ''} onChange={(v) => updateField('gads_label', v)} />
          </div>
        </section>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
            {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      />
    </div>
  );
}

function TextareaField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 py-2 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      />
    </div>
  );
}
