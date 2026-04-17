import React, { useEffect, useMemo, useState } from 'react';
import { fetchAdminApi } from '@/src/lib/api';
import {
  Activity,
  Check,
  Clock3,
  Loader2,
  Save,
  Settings2,
  ShoppingBag,
  Store,
  Target,
  Zap,
} from 'lucide-react';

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

type BotKey = 'shopee' | 'amazon' | 'magalu' | 'awin';

type BotSettings = {
  active: boolean;
  interval: number;
  categories: string[];
  post_whatsapp: boolean;
  post_telegram: boolean;
  last_run: string | null;
  min_commission?: number;
};

type AwinStatus = {
  latestCouponAt: string | null;
  latestProductAt: string | null;
  couponCount24h: number;
  productCount24h: number;
};

type AwinAdvertiserHealth = {
  advertiser_id: number;
  advertiser_name: string;
  platform: string;
  default_category: string;
  joined: boolean;
  ingestion_mode: 'enhanced_api' | 'classic_feed' | 'unavailable';
  quarantine?: {
    active: boolean;
    failures: number;
    until: string | null;
    reason: string | null;
  };
  feed_count: number;
  preferred_feed: {
    format: string | null;
    language: string | null;
    region: string | null;
    vertical: string | null;
    last_imported: string | null;
    product_count: string | null;
    feed_id: string | null;
    feed_name: string | null;
  } | null;
};

type AutomationRunsData = {
  generated_at: string;
  window_start: string;
  bots: Array<{
    id: string;
    is_active: number;
    interval_min: number;
    last_run: string | null;
    current_page: number | null;
    post_whatsapp: number;
    post_telegram: number;
    updated_at: string | null;
  }>;
  products_24h: Array<{ bot: string; qty: number | string }>;
  products_by_hour: Array<{ hour_slot: string; bot: string; qty: number | string }>;
  queue_24h: Array<{ channel: string; status: string; qty: number | string }>;
};

const DEFAULT_BOT_SETTINGS: BotSettings = {
  active: false,
  interval: 10,
  categories: [],
  post_whatsapp: false,
  post_telegram: false,
  last_run: null,
};

const BOT_META: Record<BotKey, {
  id: string;
  title: string;
  shortLabel: string;
  description: string;
  sourceType: string;
  reliability: string;
  accent: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  importPerRun: number;
}> = {
  shopee: {
    id: 'shopee_bot',
    title: 'Shopee',
    shortLabel: 'Shopee',
    description: 'API oficial com prioridade por categoria e comissão mínima.',
    sourceType: 'API oficial',
    reliability: 'Alta',
    accent: 'border-sky-200 bg-sky-50 text-sky-700',
    icon: ShoppingBag,
    importPerRun: 36,
  },
  amazon: {
    id: 'amazon_bot',
    title: 'Amazon',
    shortLabel: 'Amazon',
    description: 'Scraping controlado com captura de imagem e envio para a fila.',
    sourceType: 'Scraping HTML',
    reliability: 'Média',
    accent: 'border-amber-200 bg-amber-50 text-amber-700',
    icon: Store,
    importPerRun: 18,
  },
  magalu: {
    id: 'magalu_bot',
    title: 'Magalu',
    shortLabel: 'Magalu',
    description: 'Vitrine Magazine Você com parser de preço e imagem em alta.',
    sourceType: 'Scraping HTML',
    reliability: 'Média',
    accent: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    icon: Store,
    importPerRun: 18,
  },
  awin: {
    id: 'awin_bot',
    title: 'AWIN',
    shortLabel: 'AWIN',
    description: 'Cupons pela API. Produtos AWIN continuam em modo conservador para manter o worker estável.',
    sourceType: 'API + feed opcional',
    reliability: 'Alta para cupons',
    accent: 'border-violet-200 bg-violet-50 text-violet-700',
    icon: Zap,
    importPerRun: 24,
  },
};

export function AutomationTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedBot, setSelectedBot] = useState<BotKey>('shopee');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [botSettings, setBotSettings] = useState<Record<BotKey, BotSettings>>({
    shopee: { ...DEFAULT_BOT_SETTINGS, min_commission: 10 },
    amazon: { ...DEFAULT_BOT_SETTINGS },
    magalu: { ...DEFAULT_BOT_SETTINGS },
    awin: { ...DEFAULT_BOT_SETTINGS, active: true },
  });
  const [awinStatus, setAwinStatus] = useState<AwinStatus>({
    latestCouponAt: null,
    latestProductAt: null,
    couponCount24h: 0,
    productCount24h: 0,
  });
  const [awinFeedHealth, setAwinFeedHealth] = useState<AwinAdvertiserHealth[]>([]);
  const [runsData, setRunsData] = useState<AutomationRunsData | null>(null);

  useEffect(() => {
    void fetchSettings();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  async function fetchSettings() {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [shopeeRes, amazonRes, magaluRes, awinRes, awinStatusRes, awinFeedRes, runsRes] = await Promise.all([
        fetchBotSettings('shopee_bot'),
        fetchBotSettings('amazon_bot'),
        fetchBotSettings('magalu_bot'),
        fetchBotSettings('awin_bot'),
        fetchAwinStatus(),
        fetchAwinFeedHealth(),
        fetchAutomationRuns(),
      ]);

      setBotSettings({
        shopee: shopeeRes ? { ...DEFAULT_BOT_SETTINGS, ...shopeeRes, min_commission: shopeeRes.min_commission || 10 } : { ...DEFAULT_BOT_SETTINGS, min_commission: 10 },
        amazon: amazonRes ? { ...DEFAULT_BOT_SETTINGS, ...amazonRes } : { ...DEFAULT_BOT_SETTINGS },
        magalu: magaluRes ? { ...DEFAULT_BOT_SETTINGS, ...magaluRes } : { ...DEFAULT_BOT_SETTINGS },
        awin: awinRes ? { ...DEFAULT_BOT_SETTINGS, ...awinRes } : { ...DEFAULT_BOT_SETTINGS, active: true },
      });
      setAwinStatus(awinStatusRes);
      setAwinFeedHealth(awinFeedRes);
      setRunsData(runsRes);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Falha ao carregar automação.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchBotSettings(id: string) {
    const data = await fetchAdminApi('/admin-automation');
    const botData = (data as any[]).find(b => b.id === id);
    if (!botData) return null;

    return {
      active: botData.is_active,
      interval: botData.interval_min,
      categories: Array.isArray(botData.categories) ? botData.categories : (typeof botData.categories === 'string' ? JSON.parse(botData.categories) : []),
      post_whatsapp: botData.post_whatsapp,
      post_telegram: botData.post_telegram,
      last_run: botData.last_run || null,
      min_commission: botData.min_commission ?? undefined,
    } satisfies BotSettings;
  }

  async function fetchAwinStatus(): Promise<AwinStatus> {
    const data = await fetchAdminApi('/admin-awin-status');
    return data as AwinStatus;
  }

  async function fetchAwinFeedHealth(): Promise<AwinAdvertiserHealth[]> {
    const response = await fetch('/api/awin-feed-health');
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error || 'Falha ao carregar diagnóstico AWIN.');
    }
    return Array.isArray(payload?.advertisers) ? payload.advertisers : [];
  }

  async function fetchAutomationRuns(): Promise<AutomationRunsData> {
    const payload = await fetchAdminApi('/admin-automation-runs');
    return payload as AutomationRunsData;
  }

  async function handleSaveBot(botKey: BotKey) {
    setSaving(true);
    setErrorMessage(null);

    try {
      const settings = botSettings[botKey];
      const payload = {
        id: BOT_META[botKey].id,
        is_active: settings.active,
        interval_min: settings.interval,
        categories: settings.categories,
        post_whatsapp: settings.post_whatsapp,
        post_telegram: settings.post_telegram,
        updated_at: new Date().toISOString(),
        ...(botKey === 'shopee' ? { min_commission: settings.min_commission || 10 } : {}),
      };

      await fetchAdminApi('/admin-automation', {
        method: 'POST',
        body: JSON.stringify({ ...payload, categories: JSON.stringify(payload.categories) })
      });

      await fetchSettings();
      alert(`Configurações de ${BOT_META[botKey].title} salvas.`);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Falha ao salvar bot.');
      alert(`Erro ao salvar ${BOT_META[botKey].title}: ${error?.message || 'falha desconhecida'}`);
    } finally {
      setSaving(false);
    }
  }

  function updateBot(botKey: BotKey, patch: Partial<BotSettings>) {
    setBotSettings((prev) => ({
      ...prev,
      [botKey]: { ...prev[botKey], ...patch },
    }));
  }

  function toggleCategory(botKey: BotKey, category: string) {
    setBotSettings((prev) => {
      const current = prev[botKey];
      const categories = current.categories.includes(category)
        ? current.categories.filter((item) => item !== category)
        : [...current.categories, category];

      return {
        ...prev,
        [botKey]: { ...current, categories },
      };
    });
  }

  const activeCount = useMemo(
    () => (Object.values(botSettings).filter((bot: any) => bot.active).length),
    [botSettings],
  );

  const currentBot = botSettings[selectedBot];
  const currentMeta = BOT_META[selectedBot];
  const CurrentBotIcon = currentMeta.icon;
  const currentStatus = getBotRunStatus(currentBot, nowTick);
  const importedByBot = useMemo(() => mapQtyByKey(runsData?.products_24h, 'bot'), [runsData]);
  const queueByStatus = useMemo(() => mapQtyByKey(runsData?.queue_24h, 'status'), [runsData]);
  const queueByChannel = useMemo(() => mapQtyByKey(runsData?.queue_24h, 'channel'), [runsData]);
  const totalImported24h = Object.values(importedByBot).reduce((sum, qty) => sum + qty, 0);

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="animate-spin text-blue-600" size={28} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl space-y-4">
      {errorMessage && (
        <div className="ui-card border border-red-200 bg-red-50 p-3 text-xs text-red-700">{errorMessage}</div>
      )}

      <section className="ui-card overflow-hidden">
        <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-emerald-50 px-4 py-5 md:px-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-700">
                <Settings2 size={12} />
                Central de bots
              </div>
              <h2 className="mt-3 text-2xl font-semibold text-slate-900">Operação automática das ofertas</h2>
              <p className="mt-2 text-sm text-slate-500">
                O worker está bem mais preparado hoje para operar Shopee, Amazon, Magalu e AWIN juntos:
                fila separada, cache versionado e menos trabalho repetido por ciclo. O único ponto que ainda
                fica em modo conservador é a importação de produtos AWIN por feed CSV, porque ela é bem mais pesada.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <OverviewPill label="Bots ativos" value={`${activeCount}/4`} />
              <OverviewPill label="Fila" value="Centralizada" />
              <OverviewPill label="Cache" value="Versionado" />
              <OverviewPill label="Worker" value="Mais leve" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(BOT_META) as BotKey[]).map((botKey) => {
            const meta = BOT_META[botKey];
            const settings = botSettings[botKey];
            const Icon = meta.icon;
            const active = selectedBot === botKey;

            return (
              <button
                key={botKey}
                type="button"
                onClick={() => setSelectedBot(botKey)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active ? 'border-slate-900 bg-slate-900 text-white shadow-lg' : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${active ? 'border-white/20 bg-white/10 text-white' : meta.accent}`}>
                    <Icon size={18} />
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] ${
                    settings.active
                      ? active ? 'bg-emerald-400/20 text-emerald-100' : 'bg-emerald-50 text-emerald-700'
                      : active ? 'bg-white/10 text-white/80' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {settings.active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="text-sm font-semibold">{meta.title}</div>
                  <p className={`mt-1 text-xs ${active ? 'text-slate-200' : 'text-slate-500'}`}>{meta.description}</p>
                </div>

                <div className={`mt-4 grid grid-cols-2 gap-2 text-[11px] ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                  <BotMiniStat label="Intervalo" value={`${settings.interval}m`} active={active} />
                  <BotMiniStat label="Status" value={getBotRunStatus(settings, nowTick).chipLabel} active={active} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="ui-card p-4 md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Janela operacional 24h</div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">Importacao e fila por bot</h3>
            <p className="mt-1 text-xs text-slate-500">
              Atualizado em {formatDateTime(runsData?.generated_at || null)}.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Total importado</div>
            <div className="text-lg font-semibold text-slate-900">{totalImported24h} produtos</div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <DataPoint label="Shopee 24h" value={String(importedByBot.shopee || 0)} />
          <DataPoint label="Amazon 24h" value={String(importedByBot.amazon || 0)} />
          <DataPoint label="Magalu 24h" value={String(importedByBot.magalu || 0)} />
          <DataPoint label="AWIN 24h" value={String(importedByBot.awin || 0)} />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <DataPoint label="Fila pendente" value={String(queueByStatus.pending || 0)} />
          <DataPoint label="Fila processando" value={String(queueByStatus.processing || 0)} />
          <DataPoint label="Fila falhou" value={String(queueByStatus.failed || 0)} />
          <DataPoint label="Fila enviada" value={String(queueByStatus.sent || 0)} />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <DataPoint label="WhatsApp fila (24h)" value={String(queueByChannel.whatsapp || 0)} />
          <DataPoint label="Telegram fila (24h)" value={String(queueByChannel.telegram || 0)} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="ui-card p-4 md:p-5">
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-start md:justify-between">
            <div>
              <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${currentMeta.accent}`}>
                <CurrentBotIcon size={12} />
                {currentMeta.shortLabel}
              </div>
              <h3 className="mt-3 text-xl font-semibold text-slate-900">Configuração do bot</h3>
              <p className="mt-1 text-sm text-slate-500">{currentMeta.description}</p>
            </div>

            <button
              type="button"
              onClick={() => updateBot(selectedBot, { active: !currentBot.active })}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold ${
                currentBot.active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {currentBot.active ? 'Bot ativo' : 'Bot pausado'}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MetricCard label="Origem" value={currentMeta.sourceType} icon={Activity} />
            <MetricCard label="Confiabilidade" value={currentMeta.reliability} icon={Target} />
            <MetricCard label="Última execução" value={formatDateTime(currentBot.last_run)} icon={Clock3} />
            <MetricCard
              label="Saúde do cron"
              value={currentStatus.healthLabel}
              icon={Zap}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
            <MetricCard label="Intervalo configurado" value={`${currentBot.interval} minutos`} icon={Clock3} compact />
            <MetricCard label="Importação por ciclo" value={`${currentMeta.importPerRun} produtos`} icon={ShoppingBag} compact />
            <MetricCard label="Próxima janela" value={currentStatus.nextRunLabel} icon={Activity} compact />
            <MetricCard label="Cadência nos grupos" value="1 post por hora" icon={Target} compact />
          </div>

          {selectedBot === 'awin' && (
            <>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Ultimo cupom" value={formatDateTime(awinStatus.latestCouponAt)} icon={Zap} compact />
                <MetricCard label="Ultimo produto" value={formatDateTime(awinStatus.latestProductAt)} icon={ShoppingBag} compact />
                <MetricCard label="Cupons 24h" value={String(awinStatus.couponCount24h)} icon={Activity} compact />
                <MetricCard label="Produtos 24h" value={String(awinStatus.productCount24h)} icon={Activity} compact />
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Diagnóstico de feeds AWIN</div>
                    <p className="mt-1 text-xs text-slate-500">Mostra por anunciante se a ingestão vai por `enhanced_api`, `classic_feed` ou se não há feed utilizável.</p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {awinFeedHealth.length === 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-500">
                      Nenhum anunciante AWIN com diagnóstico disponível.
                    </div>
                  )}

                  {awinFeedHealth.map((advertiser) => (
                    <div key={advertiser.advertiser_id} className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{advertiser.advertiser_name}</div>
                          <div className="mt-1 text-xs text-slate-500">
                            {advertiser.default_category} • {advertiser.preferred_feed?.format || 'Sem formato'} • {advertiser.preferred_feed?.language || 'Sem idioma'}
                          </div>
                        </div>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                          advertiser.ingestion_mode === 'enhanced_api'
                            ? 'bg-emerald-50 text-emerald-700'
                            : advertiser.ingestion_mode === 'classic_feed'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                        }`}>
                          {advertiser.ingestion_mode}
                        </span>
                      </div>

                        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                          <DataPoint label="Ultimo import do feed" value={formatDateTime(advertiser.preferred_feed?.last_imported || null)} />
                          <DataPoint label="Produtos no feed" value={advertiser.preferred_feed?.product_count || 'Sem dados'} />
                          <DataPoint
                            label="Quarentena"
                            value={advertiser.quarantine?.active
                              ? `Ativa até ${formatDateTime(advertiser.quarantine.until || null)}`
                              : `Normal (${advertiser.quarantine?.failures || 0} falhas)`}
                          />
                        </div>

                      {advertiser.quarantine?.reason && (
                        <div className="mt-2 text-xs text-slate-500">
                          Motivo recente: {advertiser.quarantine.reason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="mt-5 space-y-5">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Intervalo (minutos)</div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="1"
                  max="120"
                  step="1"
                  value={currentBot.interval}
                  onChange={(e) => updateBot(selectedBot, { interval: Number(e.target.value) })}
                  className="w-full accent-slate-900"
                />
                <span className="min-w-[72px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-sm font-semibold text-slate-700">
                  {currentBot.interval}m
                </span>
              </div>
            </div>

            {selectedBot === 'shopee' && (
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Comissão mínima</div>
                <div className="flex flex-wrap gap-2">
                  {[10, 20, 30, 50].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateBot('shopee', { min_commission: value })}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                        (botSettings.shopee.min_commission || 10) === value
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      +{value}%
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Categorias</div>
                  <p className="mt-1 text-xs text-slate-500">Essas categorias servem como referência operacional e de distribuição. A coleta para o site segue ampla.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateBot(selectedBot, { categories: CATEGORY_OPTIONS })}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBot(selectedBot, { categories: [] })}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {CATEGORY_OPTIONS.map((category) => {
                  const active = currentBot.categories.includes(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => toggleCategory(selectedBot, category)}
                      className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Distribuição</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <ToggleCard
                  label="WhatsApp"
                  description="Enfileira ofertas para grupos e comunidades ativos"
                  active={currentBot.post_whatsapp}
                  onClick={() => updateBot(selectedBot, { post_whatsapp: !currentBot.post_whatsapp })}
                />
                <ToggleCard
                  label="Telegram"
                  description="Enfileira ofertas para o canal configurado"
                  active={currentBot.post_telegram}
                  onClick={() => updateBot(selectedBot, { post_telegram: !currentBot.post_telegram })}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              {selectedBot === 'awin'
                ? 'AWIN está configurada para priorizar estabilidade. Produtos por feed pesado só devem ser reativados com um fluxo dedicado.'
                : 'Esse bot publica no pipeline padrão: salvar produto, atualizar cache uma vez e enfileirar distribuição.'}
            </p>

            <button
              type="button"
              onClick={() => void handleSaveBot(selectedBot)}
              disabled={saving}
              className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800"
            >
              {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
              {saving ? 'Salvando...' : `Salvar ${currentMeta.title}`}
            </button>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="ui-card p-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-700">
              <Activity size={12} />
              Leitura rápida
            </div>
            <div className="mt-4 space-y-3">
              <DataPoint label="Bot selecionado" value={currentMeta.title} />
              <DataPoint label="Última execução" value={formatDateTime(currentBot.last_run)} />
              <DataPoint label="Categorias ativas" value={String(currentBot.categories.length || CATEGORY_OPTIONS.length)} />
              <DataPoint label="Destino" value={resolveDestinationLabel(currentBot)} />
              <DataPoint label="Status do cron" value={currentStatus.healthLabel} />
            </div>
          </section>

          <section className="ui-card p-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-700">
              <Zap size={12} />
              Recomendações
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-600">
              <Recommendation text="O site agora prioriza volume: cada bot importa um lote maior por ciclo para acelerar o crescimento do catálogo." />
              <Recommendation text="WhatsApp e Telegram usam cadência mínima de 60 minutos por destino, mirando perto de 24 posts por dia." />
              <Recommendation text="A fila prioriza premium, depois ok, e só usa fallback quando falta produto melhor para não deixar o grupo vazio." />
              <Recommendation text="AWIN continua mais conservadora para produtos pesados por feed, enquanto cupons seguem sendo o caminho mais estável." />
            </div>
          </section>
        </aside>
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
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:bg-white"
    >
      <div>
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
        <p className="mt-2 text-[11px] font-semibold text-slate-600">{active ? 'Ativo' : 'Pausado'}</p>
      </div>
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full border ${
          active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-white text-slate-400'
        }`}
      >
        {active && <Check size={14} />}
      </span>
    </button>
  );
}

function OverviewPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  compact = false,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  compact?: boolean;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-slate-50 ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-center gap-2 text-slate-500">
        <Icon size={14} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">{label}</span>
      </div>
      <div className="mt-2 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function BotMiniStat({
  label,
  value,
  active,
}: {
  label: string;
  value: string;
  active: boolean;
}) {
  return (
    <div className={`rounded-xl border px-2.5 py-2 ${active ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em]">{label}</div>
      <div className="mt-1 text-xs font-semibold">{value}</div>
    </div>
  );
}

function DataPoint({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function Recommendation({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      {text}
    </div>
  );
}

function mapQtyByKey<T extends Record<string, any>>(rows: T[] | undefined | null, key: keyof T) {
  return (rows || []).reduce<Record<string, number>>((acc, row) => {
    const bucket = String(row?.[key] || '').toLowerCase();
    if (!bucket) return acc;
    acc[bucket] = (acc[bucket] || 0) + Number(row?.qty || 0);
    return acc;
  }, {});
}

function resolveDestinationLabel(settings: BotSettings) {
  if (settings.post_whatsapp && settings.post_telegram) return 'WhatsApp + Telegram';
  if (settings.post_whatsapp) return 'WhatsApp';
  if (settings.post_telegram) return 'Telegram';
  return 'Só coleta';
}

function getBotRunStatus(settings: BotSettings, nowMs: number) {
  const lastRunDate = settings.last_run ? new Date(settings.last_run) : null;
  const lastRunMs = lastRunDate && !Number.isNaN(lastRunDate.getTime()) ? lastRunDate.getTime() : 0;
  const intervalMs = Math.max(1, Number(settings.interval || 1)) * 60 * 1000;

  if (!lastRunMs) {
    return {
      chipLabel: 'Sem execução',
      healthLabel: 'Aguardando primeira execução',
      nextRunLabel: 'Assim que o cron disparar',
      summaryLabel: 'Sem histórico',
    };
  }

  const diffMs = Math.max(0, nowMs - lastRunMs);
  const overdueMs = diffMs - intervalMs;
  const nextRunMs = lastRunMs + intervalMs;

  if (overdueMs > intervalMs * 2) {
    return {
      chipLabel: 'Atrasado',
      healthLabel: 'Atrasado além do intervalo',
      nextRunLabel: `Venceu há ${formatDuration(overdueMs)}`,
      summaryLabel: `Última há ${formatDuration(diffMs)}`,
    };
  }

  if (overdueMs > 0) {
    return {
      chipLabel: 'No limite',
      healthLabel: 'Execucao pendente',
      nextRunLabel: `Venceu há ${formatDuration(overdueMs)}`,
      summaryLabel: `Última há ${formatDuration(diffMs)}`,
    };
  }

  return {
    chipLabel: 'No prazo',
    healthLabel: 'Dentro do intervalo',
    nextRunLabel: `Em ${formatDuration(nextRunMs - nowMs)}`,
    summaryLabel: `Última há ${formatDuration(diffMs)}`,
  };
}

function formatDuration(ms: number) {
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  if (totalMinutes < 1) return 'menos de 1 min';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!minutes) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

function formatDateTime(raw: string | null) {
  if (!raw) return 'Sem dados';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Sem dados';
  return dt.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
