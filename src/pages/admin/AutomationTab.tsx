import React, { useState, useEffect } from 'react';
import { 
  Zap, Settings, Power, Clock, Percent,
  MessageSquare, Send, Check, Loader2, Save,
  AlertTriangle, RefreshCw
} from 'lucide-react';
import { supabase } from '@/src/lib/supabase';

export function AutomationTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState({
    active: false,
    interval: 10,
    min_commission: 10,
    post_whatsapp: false,
    post_telegram: false,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('automation_settings')
      .select('*')
      .eq('id', 'shopee_bot')
      .single();

    if (data) {
      setSettings({
        active: data.is_active,
        interval: data.interval_min,
        min_commission: data.min_commission,
        post_whatsapp: data.post_whatsapp,
        post_telegram: data.post_telegram,
      });
    }
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('automation_settings')
      .update({
        is_active: settings.active,
        interval_min: settings.interval,
        min_commission: settings.min_commission,
        post_whatsapp: settings.post_whatsapp,
        post_telegram: settings.post_telegram,
        updated_at: new Date().toISOString()
      })
      .eq('id', 'shopee_bot');

    if (!error) {
      alert('Configurações salvas! O robô será atualizado no próximo pulso.');
    } else {
      alert('Erro ao salvar: ' + error.message);
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="bg-gray-900 p-8 rounded-3xl border border-white/5 relative overflow-hidden shadow-2xl">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-primary/20 rounded-lg text-primary">
                <Zap size={20} />
              </div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Auto-Minerador Shopee</h2>
            </div>
            <p className="text-gray-400 text-sm max-w-lg">
              Nosso robô inteligente minera produtos em alta na Shopee, filtra os que pagam melhor comissão
              e publica automaticamente nos seus canais.
            </p>
          </div>

          <button
            onClick={() => setSettings({ ...settings, active: !settings.active })}
            className={`flex items-center gap-3 px-8 py-4 rounded-2xl font-black uppercase text-xs tracking-widest transition-all ${
              settings.active 
              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 hover:scale-105 active:scale-95' 
              : 'bg-white/5 text-gray-500 border border-white/5 hover:bg-white/10'
            }`}
          >
            <Power size={18} />
            {settings.active ? 'Robô Online' : 'Robô Offline'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Filtros e Inteligência */}
        <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex items-center gap-2 mb-2">
            <Settings size={18} className="text-slate-900" />
            <h3 className="font-bold text-slate-900 uppercase text-xs tracking-widest">Inteligência do Robô</h3>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">
                Intervalo de Postagem (em minutos)
              </label>
              <div className="flex items-center gap-4">
                <input 
                  type="range" 
                  min="1" max="120" step="1"
                  value={settings.interval}
                  onChange={(e) => setSettings({ ...settings, interval: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
                <div className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold min-w-[100px] text-center">
                  {settings.interval} MIN
                </div>
              </div>
            </div>

            <div className="pt-4">
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">
                Comissão Mínima Desejada
              </label>
              <div className="flex flex-wrap gap-2">
                {[10, 20, 30, 50].map((val) => (
                  <button
                    key={val}
                    onClick={() => setSettings({ ...settings, min_commission: val })}
                    className={`px-6 py-3 rounded-xl font-bold text-xs transition-all ${
                      settings.min_commission === val 
                      ? 'bg-primary text-gray-900 shadow-md shadow-primary/20 scale-105' 
                      : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                    }`}
                  >
                    +{val}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Canais de Saída */}
        <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex items-center gap-2 mb-2">
            <Send size={18} className="text-slate-900" />
            <h3 className="font-bold text-slate-900 uppercase text-xs tracking-widest">Canais Ativos (Auto-Post)</h3>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={() => setSettings({ ...settings, post_whatsapp: !settings.post_whatsapp })}
              className={`flex items-center justify-between p-5 rounded-2xl border-2 transition-all group ${
                settings.post_whatsapp 
                ? 'border-emerald-100 bg-emerald-50 text-emerald-900' 
                : 'border-gray-50 bg-gray-50 text-gray-400 grayscale'
              }`}
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${settings.post_whatsapp ? 'bg-emerald-500 text-white' : 'bg-gray-200 text-gray-400'}`}>
                  <MessageSquare size={20} />
                </div>
                <div className="text-left">
                  <p className="font-bold uppercase text-[10px] tracking-widest">WhatsApp</p>
                  <p className="text-[10px] opacity-60">Status: {settings.post_whatsapp ? 'Ativo' : 'Pausado'}</p>
                </div>
              </div>
              <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                settings.post_whatsapp ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-gray-300'
              }`}>
                {settings.post_whatsapp && <Check size={14} />}
              </div>
            </button>

            <button
              onClick={() => setSettings({ ...settings, post_telegram: !settings.post_telegram })}
              className={`flex items-center justify-between p-5 rounded-2xl border-2 transition-all group ${
                settings.post_telegram 
                ? 'border-sky-100 bg-sky-50 text-sky-900' 
                : 'border-gray-50 bg-gray-50 text-gray-400 grayscale'
              }`}
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${settings.post_telegram ? 'bg-sky-500 text-white' : 'bg-gray-200 text-gray-400'}`}>
                  <Send size={20} />
                </div>
                <div className="text-left">
                  <p className="font-bold uppercase text-[10px] tracking-widest">Telegram</p>
                  <p className="text-[10px] opacity-60">Status: {settings.post_telegram ? 'Ativo' : 'Pausado'}</p>
                </div>
              </div>
              <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                settings.post_telegram ? 'border-sky-500 bg-sky-500 text-white' : 'border-gray-300'
              }`}>
                {settings.post_telegram && <Check size={14} />}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Botão Salvar Principal */}
      <div className="flex flex-col md:flex-row items-center justify-between bg-slate-900 p-8 rounded-3xl shadow-xl gap-6">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-white/5 rounded-2xl text-amber-500 border border-white/5">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-white font-bold uppercase text-[10px] tracking-[0.2em] mb-1 leading-none">Verificação de Segurança</p>
            <p className="text-white/40 text-[10px] font-bold uppercase tracking-widest leading-relaxed">
              Deduplicação por <span className="text-primary underline">Nome de Produto</span> ativa (limite de 24h).
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full md:w-auto flex items-center justify-center gap-3 bg-primary text-gray-900 px-12 py-5 rounded-2xl font-black uppercase text-xs tracking-[0.2em] hover:bg-white transition-all shadow-lg active:scale-95 disabled:opacity-50"
        >
          {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Salvar Configurações
        </button>
      </div>

      {/* Dica do Especialista */}
      <div className="flex items-center gap-3 justify-center text-[9px] text-gray-400 font-bold uppercase tracking-widest py-4 border-t border-gray-100">
        <RefreshCw size={12} className="text-primary animate-spin-slow" />
        O robô busca ofertas AMS com comissão entre <span className="text-slate-800">60% e 83%</span> por padrão.
      </div>
    </div>
  );
}
