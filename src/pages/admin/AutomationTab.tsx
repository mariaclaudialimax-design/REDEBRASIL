import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Check, Loader2, Save, Zap } from 'lucide-react';

const CATEGORY_OPTIONS = [
  'Eletrônicos',
  'Casa e Decoração',
  'Esportes e Lazer',
  'Moda e Acessórios',
  'Automotivo',
  'Bebês',
  'Pet',
  'Pesca',
  'Beleza e Saúde',
  'Alimentos e Bebidas',
];

export function AutomationTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [settings, setSettings] = useState({
    active: false,
    interval: 10,
    min_commission: 10,
    categories: [] as string[],
    post_whatsapp: false,
    post_telegram: false,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  async function fetchSettings() {
    setLoading(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.from('automation_settings').select('*').eq('id', 'shopee_bot').single();
      if (error) throw error;
      if (data) {
        setSettings({
          active: data.is_active,
          interval: data.interval_min,
          min_commission: data.min_commission,
          categories: Array.isArray(data.categories) ? data.categories : [],
          post_whatsapp: data.post_whatsapp,
          post_telegram: data.post_telegram,
        });
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'Falha ao carregar automação.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    const { error } = await supabase
      .from('automation_settings')
      .update({
        is_active: settings.active,
        interval_min: settings.interval,
        min_commission: settings.min_commission,
        categories: settings.categories,
        post_whatsapp: settings.post_whatsapp,
        post_telegram: settings.post_telegram,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'shopee_bot');
    if (!error) alert('Configurações salvas.');
    else alert('Erro ao salvar: ' + error.message);
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="animate-spin text-blue-600" size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl">
      {errorMessage && (
        <div className="ui-card p-3 border border-red-200 bg-red-50 text-xs text-red-700">
          {errorMessage}
        </div>
      )}
      <div className="ui-card p-4 flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
            <Zap size={12} />
            Automação
          </div>
          <h2 className="mt-2 text-xl font-semibold text-slate-900">Bot de mineração Shopee</h2>
          <p className="text-xs text-slate-500">Configura intervalo, filtros e canais de envio</p>
        </div>
        <button
          onClick={() => setSettings((prev) => ({ ...prev, active: !prev.active }))}
          className={`rounded-md border px-3 py-2 text-xs font-semibold ${
            settings.active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#e1e1e1] bg-[#f7f7f7] text-slate-600'
          }`}
        >
          {settings.active ? 'Ativo' : 'Inativo'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="ui-card p-4 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Inteligência do bot</h3>
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Intervalo (minutos)</label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="1"
                max="120"
                step="1"
                value={settings.interval}
                onChange={(e) => setSettings((prev) => ({ ...prev, interval: Number(e.target.value) }))}
                className="w-full accent-blue-600"
              />
              <span className="rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-2 py-1 text-xs font-semibold text-slate-700 min-w-[64px] text-center">
                {settings.interval}m
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Comissão mínima</label>
            <div className="flex flex-wrap gap-2">
              {[10, 20, 30, 50].map((val) => (
                <button
                  key={val}
                  onClick={() => setSettings((prev) => ({ ...prev, min_commission: val }))}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                    settings.min_commission === val
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-[#e1e1e1] bg-white text-slate-600 hover:bg-[#f7f7f7]'
                  }`}
                >
                  +{val}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias prioritárias</label>
            <p className="text-xs text-slate-500">
              O bot vai dar preferência para produtos dessas categorias ao importar da Shopee.
            </p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((category) => {
                const active = settings.categories.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        categories: active
                          ? prev.categories.filter((item) => item !== category)
                          : [...prev.categories, category],
                      }))
                    }
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-[#e1e1e1] bg-white text-slate-600 hover:bg-[#f7f7f7]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="ui-card p-4 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Canais de publicação</h3>
          <ToggleCard
            label="WhatsApp"
            active={settings.post_whatsapp}
            onClick={() => setSettings((prev) => ({ ...prev, post_whatsapp: !prev.post_whatsapp }))}
          />
          <ToggleCard
            label="Telegram"
            active={settings.post_telegram}
            onClick={() => setSettings((prev) => ({ ...prev, post_telegram: !prev.post_telegram }))}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
          {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
          {saving ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </div>
    </div>
  );
}

function ToggleCard({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full ui-card-muted px-3 py-3 flex items-center justify-between text-left">
      <div>
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{active ? 'Ativo' : 'Pausado'}</p>
      </div>
      <span
        className={`h-6 min-w-6 rounded-md border flex items-center justify-center ${
          active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#dddddd] bg-white text-slate-400'
        }`}
      >
        {active && <Check size={13} />}
      </span>
    </button>
  );
}
