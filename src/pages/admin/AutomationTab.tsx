import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Check, ChevronRight, Clock3, Loader2, Save, Settings2, ShoppingBag, Store, Zap } from 'lucide-react';

const CATEGORY_OPTIONS = [
  'Eletronicos',
  'Casa e Decoracao',
  'Esportes e Lazer',
  'Moda e Acessorios',
  'Automotivo',
  'Bebes',
  'Pet',
  'Pesca',
  'Beleza e Saude',
  'Alimentos e Bebidas',
];

type AwinStatus = {
  latestCouponAt: string | null;
  latestProductAt: string | null;
  couponCount24h: number;
  productCount24h: number;
};

export function AutomationTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [awinStatus, setAwinStatus] = useState<AwinStatus>({
    latestCouponAt: null,
    latestProductAt: null,
    couponCount24h: 0,
    productCount24h: 0,
  });
  const [settings, setSettings] = useState({
    active: false,
    interval: 10,
    min_commission: 10,
    categories: [] as string[],
    post_whatsapp: false,
    post_telegram: false,
  });

  const [magaluSettings, setMagaluSettings] = useState({
    active: false,
    interval: 10,
    categories: [] as string[],
    post_whatsapp: false,
    post_telegram: false,
  });

  const [amazonSettings, setAmazonSettings] = useState({
    active: false,
    interval: 10,
    categories: [] as string[],
    post_whatsapp: false,
    post_telegram: false,
  });

  const [awinSettings, setAwinSettings] = useState({
    active: true,
    interval: 10,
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
      const [settingsRes, magaluRes, amazonRes, awinSettingsRes, awinRes] = await Promise.all([
        fetchShopeeSettings(),
        fetchMagaluSettings(),
        fetchAmazonSettings(),
        fetchAwinSettings(),
        fetchAwinStatus()
      ]);
      if (settingsRes) {
        setSettings(settingsRes);
      }
      if (magaluRes) {
        setMagaluSettings(magaluRes);
      }
      if (amazonRes) {
        setAmazonSettings(amazonRes);
      }
      if (awinSettingsRes) {
        setAwinSettings(awinSettingsRes);
      }
      if (awinRes) {
        setAwinStatus(awinRes);
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'Falha ao carregar automacao.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchShopeeSettings() {
    const { data, error } = await supabase.from('automation_settings').select('*').eq('id', 'shopee_bot').single();
    if (error) throw error;
    if (!data) return null;

    return {
      active: data.is_active,
      interval: data.interval_min,
      min_commission: data.min_commission,
      categories: Array.isArray(data.categories) ? data.categories : [],
      post_whatsapp: data.post_whatsapp,
      post_telegram: data.post_telegram,
    };
  }

  async function fetchMagaluSettings() {
    const { data, error } = await supabase.from('automation_settings').select('*').eq('id', 'magalu_bot').single();
    if (error && error.code !== 'PGRST116') throw error;
    if (!data) return null;

    return {
      active: data.is_active,
      interval: data.interval_min,
      categories: Array.isArray(data.categories) ? data.categories : [],
      post_whatsapp: data.post_whatsapp,
      post_telegram: data.post_telegram,
    };
  }

  async function fetchAmazonSettings() {
    const { data, error } = await supabase.from('automation_settings').select('*').eq('id', 'amazon_bot').single();
    if (error && error.code !== 'PGRST116') throw error;
    if (!data) return null;

    return {
      active: data.is_active,
      interval: data.interval_min,
      categories: Array.isArray(data.categories) ? data.categories : [],
      post_whatsapp: data.post_whatsapp,
      post_telegram: data.post_telegram,
    };
  }

  async function fetchAwinSettings() {
    const { data, error } = await supabase.from('automation_settings').select('*').eq('id', 'awin_bot').maybeSingle();
    if (error) throw error;
    if (!data) return null;

    return {
      active: data.is_active,
      interval: data.interval_min,
      categories: Array.isArray(data.categories) ? data.categories : [],
      post_whatsapp: data.post_whatsapp,
      post_telegram: data.post_telegram,
    };
  }

  async function fetchAwinStatus(): Promise<AwinStatus> {
    const awinPlatforms = ['C&A', "Sam's Club"];
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [latestCouponsRes, latestProductsRes, coupons24hRes, products24hRes] = await Promise.all([
      supabase
        .from('coupons')
        .select('created_at')
        .in('platform', awinPlatforms)
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('products')
        .select('created_at')
        .in('platform', awinPlatforms)
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('coupons')
        .select('id', { count: 'exact', head: true })
        .in('platform', awinPlatforms)
        .gte('created_at', sinceIso),
      supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .in('platform', awinPlatforms)
        .gte('created_at', sinceIso),
    ]);

    if (latestCouponsRes.error) throw latestCouponsRes.error;
    if (latestProductsRes.error) throw latestProductsRes.error;
    if (coupons24hRes.error) throw coupons24hRes.error;
    if (products24hRes.error) throw products24hRes.error;

    return {
      latestCouponAt: latestCouponsRes.data?.[0]?.created_at || null,
      latestProductAt: latestProductsRes.data?.[0]?.created_at || null,
      couponCount24h: coupons24hRes.count || 0,
      productCount24h: products24hRes.count || 0,
    };
  }

  async function handleSave() {
    setSaving(true);
    const { error: shopeeError } = await supabase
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

    const { error: magaluError } = await supabase
      .from('automation_settings')
      .update({
        is_active: magaluSettings.active,
        interval_min: magaluSettings.interval,
        categories: magaluSettings.categories,
        post_whatsapp: magaluSettings.post_whatsapp,
        post_telegram: magaluSettings.post_telegram,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'magalu_bot');

    const { error: amazonError } = await supabase
      .from('automation_settings')
      .update({
        is_active: amazonSettings.active,
        interval_min: amazonSettings.interval,
        categories: amazonSettings.categories,
        post_whatsapp: amazonSettings.post_whatsapp,
        post_telegram: amazonSettings.post_telegram,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'amazon_bot');

    const awinPayload = {
      id: 'awin_bot',
      is_active: awinSettings.active,
      interval_min: awinSettings.interval,
      categories: awinSettings.categories,
      post_whatsapp: awinSettings.post_whatsapp,
      post_telegram: awinSettings.post_telegram,
      updated_at: new Date().toISOString(),
    };
    const { error: awinError } = await supabase
      .from('automation_settings')
      .upsert(awinPayload, { onConflict: 'id' });

    if (!shopeeError && !magaluError && !amazonError && !awinError) {
      alert('Configuracoes salvas.');
    } else {
      alert('Erro ao salvar: ' + (shopeeError?.message || magaluError?.message || amazonError?.message || awinError?.message));
    }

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
    <div className="max-w-5xl space-y-4">
      {errorMessage && (
        <div className="ui-card p-3 border border-red-200 bg-red-50 text-xs text-red-700">{errorMessage}</div>
      )}

      <div className="ui-card p-4 md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
              <Settings2 size={12} />
              Central de automacao
            </div>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">Bots e integracoes</h2>
            <p className="text-xs text-slate-500">Cada fonte de ofertas tem sua propria caixa de configuracao, status e regras.</p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <MiniStatusCard label="Shopee" value={settings.active ? 'Ativo' : 'Pausado'} tone={settings.active ? 'green' : 'slate'} />
            <MiniStatusCard label="Magalu" value={magaluSettings.active ? 'Ativo' : 'Pausado'} tone={magaluSettings.active ? 'green' : 'slate'} />
            <MiniStatusCard label="Amazon" value={amazonSettings.active ? 'Ativo' : 'Pausado'} tone={amazonSettings.active ? 'green' : 'slate'} />
            <MiniStatusCard label="AWIN" value={awinSettings.active ? 'Ativo' : 'Pausado'} tone={awinSettings.active ? 'green' : 'slate'} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <section className="ui-card p-4 space-y-4 xl:col-span-2">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
                <ShoppingBag size={12} />
                Shopee
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">Bot de mineracao Shopee</h3>
              <p className="text-xs text-slate-500">Define intervalo, comissao minima e categorias priorizadas dessa fonte.</p>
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

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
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
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Comissao minima</label>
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
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias prioritarias</label>
            <p className="text-xs text-slate-500">O bot prioriza essas categorias na importacao da Shopee.</p>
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

          <div className="flex justify-end pt-2">
            <button onClick={handleSave} disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
              {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
              {saving ? 'Salvando...' : 'Salvar configuracoes Shopee'}
            </button>
          </div>
        </section>

        <section className="ui-card p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-[#e5e7eb] bg-[#f8fafc] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-700">
                <Clock3 size={12} />
                AWIN
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">Bot AWIN</h3>
              <p className="text-xs text-slate-500">Cupons pela API e produtos pelos feeds mais recentes, no mesmo fluxo dos outros bots.</p>
            </div>
            <button
              onClick={() => setAwinSettings((prev) => ({ ...prev, active: !prev.active }))}
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                awinSettings.active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#e1e1e1] bg-[#f7f7f7] text-slate-600'
              }`}
            >
              {awinSettings.active ? 'Ativo' : 'Inativo'}
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Intervalo (minutos)</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="1"
                  max="120"
                  step="1"
                  value={awinSettings.interval}
                  onChange={(e) => setAwinSettings((prev) => ({ ...prev, interval: Number(e.target.value) }))}
                  className="w-full accent-blue-600"
                />
                <span className="rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-2 py-1 text-xs font-semibold text-slate-700 min-w-[64px] text-center">
                  {awinSettings.interval}m
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias a priorizar</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_OPTIONS.map((category) => {
                  const active = awinSettings.categories.includes(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() =>
                        setAwinSettings((prev) => ({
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

            <div className="grid grid-cols-1 gap-2">
              <DataPoint label="Lojas monitoradas" value="C&A e Sam's Club" />
              <DataPoint label="Ultimo cupom" value={formatDateTime(awinStatus.latestCouponAt)} />
              <DataPoint label="Ultimo produto" value={formatDateTime(awinStatus.latestProductAt)} />
              <DataPoint label="Cupons importados (24h)" value={String(awinStatus.couponCount24h)} />
              <DataPoint label="Produtos importados (24h)" value={String(awinStatus.productCount24h)} />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ToggleCard
                label="WhatsApp"
                description="Enfileira posts AWIN para grupos ativos"
                active={awinSettings.post_whatsapp}
                onClick={() => setAwinSettings((prev) => ({ ...prev, post_whatsapp: !prev.post_whatsapp }))}
              />
              <ToggleCard
                label="Telegram"
                description="Enfileira posts AWIN para o canal configurado"
                active={awinSettings.post_telegram}
                onClick={() => setAwinSettings((prev) => ({ ...prev, post_telegram: !prev.post_telegram }))}
              />
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={handleSave} disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
                {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                {saving ? 'Salvando...' : 'Salvar configuracoes AWIN'}
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <section className="ui-card p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
                <Store size={12} />
                Parceiro Magalu
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">Bot Magalu (Mineração)</h3>
              <p className="text-xs text-slate-500">Minerador direto da vitrine Magazine Você (Sem API).</p>
            </div>
            <button
              onClick={() => setMagaluSettings((prev) => ({ ...prev, active: !prev.active }))}
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                magaluSettings.active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#e1e1e1] bg-[#f7f7f7] text-slate-600'
              }`}
            >
              {magaluSettings.active ? 'Ativo' : 'Inativo'}
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Intervalo (minutos)</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="1"
                  max="120"
                  step="1"
                  value={magaluSettings.interval}
                  onChange={(e) => setMagaluSettings((prev) => ({ ...prev, interval: Number(e.target.value) }))}
                  className="w-full accent-blue-600"
                />
                <span className="rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-2 py-1 text-xs font-semibold text-slate-700 min-w-[64px] text-center">
                  {magaluSettings.interval}m
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias a minerar</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_OPTIONS.map((category) => {
                  const active = magaluSettings.categories.includes(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() =>
                        setMagaluSettings((prev) => ({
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

            <div className="flex justify-end pt-2">
              <button onClick={handleSave} disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
                {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                {saving ? 'Salvando...' : 'Salvar configurações Magalu'}
              </button>
            </div>
          </div>
        </section>
        <section className="ui-card p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-[#ffe7bf] bg-[#fff7e6] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#b56a00]">
                <Store size={12} />
                Amazon Brasil
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">Bot Amazon (Mineração)</h3>
              <p className="text-xs text-slate-500">Minerador direto de ofertas com sua Tag de afiliado.</p>
            </div>
            <button
              onClick={() => setAmazonSettings((prev) => ({ ...prev, active: !prev.active }))}
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                amazonSettings.active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#e1e1e1] bg-[#f7f7f7] text-slate-600'
              }`}
            >
              {amazonSettings.active ? 'Ativo' : 'Inativo'}
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Intervalo (minutos)</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="1"
                  max="120"
                  step="1"
                  value={amazonSettings.interval}
                  onChange={(e) => setAmazonSettings((prev) => ({ ...prev, interval: Number(e.target.value) }))}
                  className="w-full accent-blue-600"
                />
                <span className="rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-2 py-1 text-xs font-semibold text-slate-700 min-w-[64px] text-center">
                  {amazonSettings.interval}m
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias a minerar</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_OPTIONS.map((category) => {
                  const active = amazonSettings.categories.includes(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() =>
                        setAmazonSettings((prev) => ({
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

            <div className="flex justify-end pt-2">
              <button onClick={handleSave} disabled={saving} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
                {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                {saving ? 'Salvando...' : 'Salvar configurações Amazon'}
              </button>
            </div>
          </div>
        </section>

        <section className="ui-card p-4 space-y-4 xl:col-span-2">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
              <Zap size={12} />
              Canais compartilhados
            </div>
            <h3 className="mt-2 text-base font-semibold text-slate-900">Distribuicao dos bots</h3>
            <p className="text-xs text-slate-500">Esses canais valem como configuracao padrao para os bots ativos.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <ToggleCard
              label="WhatsApp"
              description="Envio automatico para grupos e comunidade"
              active={settings.post_whatsapp}
              onClick={() => setSettings((prev) => ({ ...prev, post_whatsapp: !prev.post_whatsapp }))}
            />
            <ToggleCard
              label="Telegram"
              description="Distribuicao automatica no canal"
              active={settings.post_telegram}
              onClick={() => setSettings((prev) => ({ ...prev, post_telegram: !prev.post_telegram }))}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function ToggleCard({
  label,
  description,
  active,
  onClick,
}: {
  label: string;
  description: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="w-full ui-card-muted px-3 py-3 flex items-center justify-between text-left">
      <div>
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{description}</p>
        <p className="mt-1 text-[11px] font-semibold text-slate-600">{active ? 'Ativo' : 'Pausado'}</p>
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

function DataPoint({ label, value }: { label: string; value: string }) {
  return (
    <div className="ui-card-muted p-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function MiniStatusCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'green' | 'slate' | 'amber';
}) {
  const toneClass =
    tone === 'green'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <div className={`rounded-xl border px-3 py-2 ${toneClass}`}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em]">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}

function formatDateTime(raw: string | null) {
  if (!raw) return 'Sem dados';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Sem dados';
  return dt.toLocaleString('pt-BR', {
    timeZone: 'America/Fortaleza',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
