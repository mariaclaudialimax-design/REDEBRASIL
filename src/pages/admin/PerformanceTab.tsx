import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import {
  BarChart3,
  CalendarDays,
  Loader2,
  MousePointerClick,
  ShoppingBag,
  Timer,
  TrendingUp,
  Users,
} from 'lucide-react';

type DatePreset = '24h' | '7d' | '30d' | '90d' | 'custom';
type SourceFilter = 'all' | 'meta' | 'google' | 'whatsapp' | 'telegram' | 'share' | 'direct' | 'other';
type PlatformFilter = 'all' | 'shopee' | 'amazon' | 'mercado livre' | 'aliexpress' | 'magalu' | 'samsung';

type EventRow = {
  event_type: string;
  product_id: string | null;
  event_source_url: string | null;
  gclid: string | null;
  fbp: string | null;
  fbc: string | null;
  value: number | null;
  created_at: string;
};

type ClickRow = {
  product_id: string | null;
  platform: string | null;
  shopee_subid: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  created_at: string;
};

type ConversionRow = {
  order_id: string;
  actual_amount: number | null;
  commission_amount: number | null;
  sub_id1: string | null;
  product_name: string | null;
  checkout_time: number | null;
  created_at: string | null;
  checkout_status: string | null;
  order_status: string | null;
  purchase_sent: boolean | null;
};

function isConversionEligible(conversion: ConversionRow) {
  const status = `${String(conversion.checkout_status || '').toLowerCase()} ${String(conversion.order_status || '').toLowerCase()}`;
  const positiveWords = ['completed', 'delivered', 'paid', 'finished', 'confirmed', 'success'];
  return positiveWords.some((word) => status.includes(word));
}

type ProductLite = {
  id: string;
  name: string;
  platform: string | null;
  category: string | null;
};

function getWindowFromPreset(preset: DatePreset, from: string, to: string) {
  const now = new Date();
  if (preset === 'custom') {
    const start = from ? new Date(`${from}T00:00:00`) : new Date(now.getTime() - 7 * 86400000);
    const end = to ? new Date(`${to}T23:59:59`) : now;
    return { start, end };
  }
  const daysByPreset: Record<Exclude<DatePreset, 'custom'>, number> = {
    '24h': 1,
    '7d': 7,
    '30d': 30,
    '90d': 90,
  };
  const days = daysByPreset[preset];
  return {
    start: new Date(now.getTime() - days * 86400000),
    end: now,
  };
}

function normalizePlatform(value: string | null | undefined): string {
  return String(value || '').trim().toLowerCase();
}

function parseUtmSource(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get('utm_source');
  } catch {
    return null;
  }
}

function detectSource(event: EventRow): SourceFilter {
  const utm = String(parseUtmSource(event.event_source_url) || '').toLowerCase().trim();
  if (utm.includes('meta') || utm.includes('facebook') || utm.includes('instagram')) return 'meta';
  if (utm.includes('google')) return 'google';
  if (utm.includes('whatsapp') || utm === 'wa') return 'whatsapp';
  if (utm.includes('telegram') || utm === 'tg') return 'telegram';
  if (utm.includes('share')) return 'share';
  if (utm) return 'other';
  if (event.gclid) return 'google';
  if (event.fbc || event.fbp) return 'meta';
  return 'direct';
}

function toDayKey(dateInput: string | number | null | undefined) {
  if (!dateInput) return '';
  const date = typeof dateInput === 'number' ? new Date(dateInput * 1000) : new Date(dateInput);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function percentile(values: number[], p: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
  return sorted[index];
}

const MAX_PRODUCT_LOOKUP_IDS = 1500;
const REQUEST_TIMEOUT_MS = 12000;

function getQueryLimitByPreset(preset: DatePreset) {
  switch (preset) {
    case '24h':
      return 2000;
    case '7d':
      return 4000;
    case '30d':
      return 7000;
    case '90d':
      return 10000;
    case 'custom':
    default:
      return 5000;
  }
}

function isMissingTableError(error: any, tableName: string) {
  const message = String(error?.message || '');
  const code = String(error?.code || '');
  return (
    code === 'PGRST205' ||
    message.includes(`Could not find the table 'public.${tableName}'`) ||
    message.toLowerCase().includes(`table "${tableName}"`) && message.toLowerCase().includes('does not exist')
  );
}

async function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export function PerformanceTab() {
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<DatePreset>('7d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');

  const [events, setEvents] = useState<EventRow[]>([]);
  const [clicks, setClicks] = useState<ClickRow[]>([]);
  const [conversions, setConversions] = useState<ConversionRow[]>([]);
  const [productsById, setProductsById] = useState<Record<string, ProductLite>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const activeControllersRef = useRef<AbortController[]>([]);

  const { start, end } = useMemo(() => getWindowFromPreset(preset, fromDate, toDate), [preset, fromDate, toDate]);

  useEffect(() => {
    fetchAnalytics();

    return () => {
      // Evita requisição pendurada ao trocar de aba/rota.
      activeControllersRef.current.forEach((controller) => controller.abort());
      activeControllersRef.current = [];
    };
  }, [preset, fromDate, toDate]);

  async function fetchAnalytics() {
    // Cancela requisições anteriores quando o usuário muda filtro rápido.
    activeControllersRef.current.forEach((controller) => controller.abort());
    activeControllersRef.current = [];

    setLoading(true);
    setErrorMessage(null);
    setIsTruncated(false);

    try {
      const startIso = start.toISOString();
      const endIso = end.toISOString();
      const queryLimit = getQueryLimitByPreset(preset);
      const warnings: string[] = [];

      const eventsController = new AbortController();
      const clicksController = new AbortController();
      const conversionsController = new AbortController();
      activeControllersRef.current.push(eventsController, clicksController, conversionsController);

      const eventsQuery = supabase
        .from('events')
        .select('event_type,product_id,event_source_url,gclid,fbp,fbc,value,created_at')
        .gte('created_at', startIso)
        .lte('created_at', endIso)
        .order('created_at', { ascending: false })
        .limit(queryLimit)
        .abortSignal(eventsController.signal);

      const clicksQuery = supabase
        .from('clicks_tracking')
        .select('product_id,platform,shopee_subid,city,region,country,created_at')
        .gte('created_at', startIso)
        .lte('created_at', endIso)
        .order('created_at', { ascending: false })
        .limit(queryLimit)
        .abortSignal(clicksController.signal);

      const conversionQuery = supabase
        .from('shopee_conversions')
        .select('order_id,actual_amount,commission_amount,sub_id1,product_name,checkout_time,created_at,checkout_status,order_status,purchase_sent')
        .gte('created_at', startIso)
        .lte('created_at', endIso)
        .order('created_at', { ascending: false })
        .limit(queryLimit)
        .abortSignal(conversionsController.signal);

      const [{ data: eventsData, error: eventsErr }, { data: clicksData, error: clicksErr }, { data: conversionsData, error: convErr }] =
        await withTimeout(
          Promise.all([eventsQuery, clicksQuery, conversionQuery]),
          REQUEST_TIMEOUT_MS,
          'Monitoramento demorou demais para responder. Tente um período menor.',
        );

      let eventRows = ((eventsData as EventRow[]) || []) as EventRow[];
      let clickRows = (clicksData || []) as ClickRow[];
      let conversionRows = (conversionsData || []) as ConversionRow[];

      if (eventsErr) {
        if (isMissingTableError(eventsErr, 'events')) {
          warnings.push('Tabela "events" não encontrada neste ambiente. Métricas de PageView/CTA usarão fallback parcial.');
          eventRows = [];
        } else {
          throw eventsErr;
        }
      }

      if (clicksErr) {
        if (isMissingTableError(clicksErr, 'clicks_tracking')) {
          warnings.push('Tabela "clicks_tracking" não encontrada neste ambiente. Métricas de redirect ficarão indisponíveis.');
          clickRows = [];
        } else {
          throw clicksErr;
        }
      }

      if (convErr) {
        if (isMissingTableError(convErr, 'shopee_conversions')) {
          warnings.push('Tabela "shopee_conversions" não encontrada neste ambiente. Métricas de compra ficarão indisponíveis.');
          conversionRows = [];
        } else {
          throw convErr;
        }
      }

      setEvents(eventRows);
      setClicks(clickRows);
      setConversions(conversionRows);
      const reachedLimit =
        eventRows.length >= queryLimit || clickRows.length >= queryLimit || conversionRows.length >= queryLimit;
      setIsTruncated(reachedLimit);
      if (reachedLimit) {
        warnings.push(
          `Para manter o painel rápido, o monitoramento limita até ${queryLimit.toLocaleString(
            'pt-BR',
          )} registros por fonte neste período.`,
        );
      }

      const productIds = new Set<string>();
      eventRows.forEach((event) => {
        if (event.product_id) productIds.add(event.product_id);
      });
      clickRows.forEach((click) => {
        if (click.product_id) productIds.add(click.product_id);
      });

      const ids = Array.from(productIds).slice(0, MAX_PRODUCT_LOOKUP_IDS);
      if (productIds.size > MAX_PRODUCT_LOOKUP_IDS) {
        warnings.push(
          `Lookup de produtos limitado a ${MAX_PRODUCT_LOOKUP_IDS.toLocaleString(
            'pt-BR',
          )} IDs para evitar travamentos.`,
        );
      }
      const map: Record<string, ProductLite> = {};
      for (let index = 0; index < ids.length; index += 200) {
        const chunk = ids.slice(index, index + 200);
        const productsController = new AbortController();
        activeControllersRef.current.push(productsController);
        const { data: productsChunk, error: productsErr } = await supabase
          .from('products')
          .select('id,name,platform,category')
          .in('id', chunk)
          .abortSignal(productsController.signal);

        if (productsErr) {
          console.warn('[PerformanceTab] products lookup warning:', productsErr);
          continue;
        }

        (productsChunk || []).forEach((product) => {
          map[product.id] = product as ProductLite;
        });
      }
      setProductsById(map);
      if (warnings.length) {
        setErrorMessage(warnings.join(' '));
      }
    } catch (err: any) {
      console.error('[PerformanceTab] analytics error:', err);
      if (String(err?.name || '') === 'AbortError') {
        setErrorMessage('Consulta cancelada ao trocar de filtro/aba. Tente novamente.');
      } else {
        setErrorMessage(err?.message || 'Erro ao carregar dados de analytics.');
      }
    } finally {
      activeControllersRef.current = [];
      setLoading(false);
    }
  }

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const source = detectSource(event);
      if (sourceFilter !== 'all' && source !== sourceFilter) return false;

      if (platformFilter !== 'all') {
        const productPlatform = normalizePlatform(productsById[event.product_id || '']?.platform);
        if (event.event_type !== 'page_view' && productPlatform && productPlatform !== platformFilter) return false;
      }

      return true;
    });
  }, [events, sourceFilter, platformFilter, productsById]);

  const filteredClicks = useMemo(() => {
    return clicks.filter((click) => {
      if (platformFilter === 'all') return true;
      const platform =
        normalizePlatform(click.platform) || normalizePlatform(productsById[click.product_id || '']?.platform);
      return platform === platformFilter;
    });
  }, [clicks, platformFilter, productsById]);

  const conversionBySubId = useMemo(() => {
    const map = new Map<string, ConversionRow>();
    conversions.forEach((conversion) => {
      if (conversion.sub_id1) map.set(conversion.sub_id1, conversion);
    });
    return map;
  }, [conversions]);

  const filteredConversions = useMemo(() => {
    if (platformFilter !== 'all' && platformFilter !== 'shopee') return [];
    return conversions.filter((conversion) => {
      // Compra contabilizada no relatório quando já foi reconciliada no Meta
      // ou quando o status da Shopee indica compra finalizada.
      return !!conversion.purchase_sent || isConversionEligible(conversion);
    });
  }, [conversions, platformFilter]);

  const summary = useMemo(() => {
    const pageViews = filteredEvents.filter((event) => event.event_type === 'page_view').length;
    const viewContent = filteredEvents.filter((event) => event.event_type === 'view').length;
    const ctaClicks = filteredEvents.filter((event) => event.event_type === 'click').length;
    const leads = filteredEvents.filter((event) => event.event_type === 'lead').length;
    const uniqueUsers = new Set(
      filteredEvents
        .map((event) => event.fbp || `${event.gclid || ''}-${event.created_at.slice(0, 13)}`)
        .filter(Boolean),
    ).size;

    const redirectClicks = filteredClicks.length;
    const purchases = filteredConversions.length;
    const revenue = filteredConversions.reduce((sum, conversion) => sum + Number(conversion.actual_amount || 0), 0);
    const commission = filteredConversions.reduce((sum, conversion) => sum + Number(conversion.commission_amount || 0), 0);

    const matchedTimes: number[] = [];
    filteredClicks.forEach((click) => {
      if (!click.shopee_subid) return;
      const conversion = conversionBySubId.get(click.shopee_subid);
      if (!conversion?.checkout_time || !click.created_at) return;
      const clickMs = new Date(click.created_at).getTime();
      const purchaseMs = conversion.checkout_time * 1000;
      const deltaMinutes = Math.max(0, (purchaseMs - clickMs) / 60000);
      if (Number.isFinite(deltaMinutes) && deltaMinutes <= 60 * 24 * 30) {
        matchedTimes.push(deltaMinutes);
      }
    });

    const avgTimeToPurchase = matchedTimes.length
      ? matchedTimes.reduce((sum, value) => sum + value, 0) / matchedTimes.length
      : 0;

    return {
      pageViews,
      viewContent,
      ctaClicks,
      leads,
      uniqueUsers,
      redirectClicks,
      purchases,
      revenue,
      commission,
      ctr: pageViews > 0 ? (ctaClicks / pageViews) * 100 : 0,
      clickToRedirectRate: ctaClicks > 0 ? (redirectClicks / ctaClicks) * 100 : 0,
      redirectToPurchaseRate: redirectClicks > 0 ? (purchases / redirectClicks) * 100 : 0,
      avgTimeToPurchase,
      p50TimeToPurchase: percentile(matchedTimes, 50),
      p80TimeToPurchase: percentile(matchedTimes, 80),
    };
  }, [filteredEvents, filteredClicks, filteredConversions, conversionBySubId]);

  const sourceBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredEvents.forEach((event) => {
      const source = detectSource(event);
      counts[source] = (counts[source] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredEvents]);

  const timeline = useMemo(() => {
    const map = new Map<string, { day: string; pageView: number; cta: number; redirects: number; purchases: number }>();

    filteredEvents.forEach((event) => {
      const day = toDayKey(event.created_at);
      if (!day) return;
      if (!map.has(day)) map.set(day, { day, pageView: 0, cta: 0, redirects: 0, purchases: 0 });
      const row = map.get(day)!;
      if (event.event_type === 'page_view') row.pageView += 1;
      if (event.event_type === 'click') row.cta += 1;
    });

    filteredClicks.forEach((click) => {
      const day = toDayKey(click.created_at);
      if (!day) return;
      if (!map.has(day)) map.set(day, { day, pageView: 0, cta: 0, redirects: 0, purchases: 0 });
      map.get(day)!.redirects += 1;
    });

    filteredConversions.forEach((conversion) => {
      const day = toDayKey(conversion.created_at || conversion.checkout_time || null);
      if (!day) return;
      if (!map.has(day)) map.set(day, { day, pageView: 0, cta: 0, redirects: 0, purchases: 0 });
      map.get(day)!.purchases += 1;
    });

    return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [filteredEvents, filteredClicks, filteredConversions]);

  const topProducts = useMemo(() => {
    const clicksByProduct = new Map<string, number>();
    filteredEvents
      .filter((event) => event.event_type === 'click' && event.product_id)
      .forEach((event) => {
        const productId = event.product_id as string;
        clicksByProduct.set(productId, (clicksByProduct.get(productId) || 0) + 1);
      });

    const purchasesByProduct = new Map<string, number>();
    filteredClicks.forEach((click) => {
      if (!click.product_id || !click.shopee_subid) return;
      const hasPurchase = conversionBySubId.has(click.shopee_subid);
      if (!hasPurchase) return;
      purchasesByProduct.set(click.product_id, (purchasesByProduct.get(click.product_id) || 0) + 1);
    });

    return Array.from(clicksByProduct.entries())
      .map(([productId, totalClicks]) => ({
        productId,
        totalClicks,
        totalPurchases: purchasesByProduct.get(productId) || 0,
        product: productsById[productId],
      }))
      .sort((a, b) => b.totalClicks - a.totalClicks)
      .slice(0, 12);
  }, [filteredEvents, filteredClicks, conversionBySubId, productsById]);

  const topRegions = useMemo(() => {
    const map = new Map<string, number>();
    filteredClicks.forEach((click) => {
      const key = [click.city, click.region, click.country].filter(Boolean).join(' / ') || 'Sem localização';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([location, total]) => ({ location, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [filteredClicks]);

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
              <BarChart3 size={12} />
              Analytics Operacional
            </div>
            <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">
              Controle completo de tráfego, cliques e compras
            </h2>
          </div>
          <button onClick={fetchAnalytics} className="ui-btn-secondary px-3 py-2 text-xs">
            Atualizar agora
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <FilterSelect label="Período" value={preset} onChange={(value) => setPreset(value as DatePreset)} options={['24h', '7d', '30d', '90d', 'custom']} />
          <FilterSelect
            label="Origem"
            value={sourceFilter}
            onChange={(value) => setSourceFilter(value as SourceFilter)}
            options={['all', 'meta', 'google', 'whatsapp', 'telegram', 'share', 'direct', 'other']}
          />
          <FilterSelect
            label="Plataforma"
            value={platformFilter}
            onChange={(value) => setPlatformFilter(value as PlatformFilter)}
            options={['all', 'shopee', 'amazon', 'mercado livre', 'aliexpress', 'magalu', 'samsung']}
          />
          <div className="ui-card-muted px-3 py-2 text-xs">
            <div className="text-slate-500 uppercase tracking-[0.12em] font-semibold">Janela ativa</div>
            <div className="mt-1 text-slate-900 font-semibold flex items-center gap-1.5">
              <CalendarDays size={13} />
              {start.toLocaleDateString('pt-BR')} - {end.toLocaleDateString('pt-BR')}
            </div>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <InputDate label="De" value={fromDate} onChange={setFromDate} />
            <InputDate label="Até" value={toDate} onChange={setToDate} />
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="ui-card p-4 border border-red-200 bg-red-50 text-sm text-red-700">{errorMessage}</div>
      )}
      {!errorMessage && isTruncated && (
        <div className="ui-card p-3 border border-amber-200 bg-amber-50 text-xs text-amber-800">
          Exibição parcial para manter o painel estável. Para precisão total, reduza o período.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Page Views" value={summary.pageViews.toLocaleString('pt-BR')} icon={Users} sub={`${summary.uniqueUsers.toLocaleString('pt-BR')} usuários únicos`} />
        <KpiCard label="Cliques no CTA" value={summary.ctaClicks.toLocaleString('pt-BR')} icon={MousePointerClick} sub={`CTR: ${summary.ctr.toFixed(1)}%`} />
        <KpiCard label="Cliques no Redirect" value={summary.redirectClicks.toLocaleString('pt-BR')} icon={TrendingUp} sub={`Passagem CTA > Redirect: ${summary.clickToRedirectRate.toFixed(1)}%`} />
        <KpiCard label="Compras Shopee" value={summary.purchases.toLocaleString('pt-BR')} icon={ShoppingBag} sub={`Redirect > Compra: ${summary.redirectToPurchaseRate.toFixed(2)}%`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="ui-card p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Timeline operacional</h3>
          <p className="text-xs text-slate-500">Page view, clique no CTA, redirect e compras por dia</p>
          <div className="mt-4">
            <TimelineBars data={timeline} />
          </div>
        </div>

        <div className="ui-card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Receita e tempo de compra</h3>
          <MetricLine label="Receita total" value={`R$ ${summary.revenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
          <MetricLine label="Comissão total" value={`R$ ${summary.commission.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
          <MetricLine label="Tempo médio até compra" value={`${summary.avgTimeToPurchase.toFixed(1)} min`} icon={Timer} />
          <MetricLine label="P50 até compra" value={`${summary.p50TimeToPurchase.toFixed(1)} min`} />
          <MetricLine label="P80 até compra" value={`${summary.p80TimeToPurchase.toFixed(1)} min`} />
          <MetricLine label="Leads WhatsApp" value={summary.leads.toLocaleString('pt-BR')} />
          <MetricLine label="View Content" value={summary.viewContent.toLocaleString('pt-BR')} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="ui-card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Origem do tráfego (eventos)</h3>
          <p className="text-xs text-slate-500">Inferido por UTM, gclid e fbp/fbc</p>
          <div className="mt-3 space-y-2">
            {sourceBreakdown.length === 0 ? (
              <EmptyLine />
            ) : (
              sourceBreakdown.map((source) => (
                <ProgressLine
                  key={source.source}
                  label={source.source}
                  value={source.count}
                  percent={(source.count / Math.max(1, filteredEvents.length)) * 100}
                />
              ))
            )}
          </div>
        </div>

        <div className="ui-card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Localização dos cliques no redirect</h3>
          <p className="text-xs text-slate-500">Top cidades/regiões por volume</p>
          <div className="mt-3 space-y-2">
            {topRegions.length === 0 ? (
              <EmptyLine />
            ) : (
              topRegions.map((item) => (
                <ProgressLine
                  key={item.location}
                  label={item.location}
                  value={item.total}
                  percent={(item.total / Math.max(1, filteredClicks.length)) * 100}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <div className="ui-card overflow-hidden">
        <div className="border-b border-[#efefef] px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Top produtos por clique e compra</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className="border-b border-[#efefef] bg-[#fafafa]">
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">Produto</th>
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">Plataforma</th>
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">Cliques CTA</th>
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">Compras atribuídas</th>
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">Taxa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {topProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Sem dados no período selecionado.
                  </td>
                </tr>
              ) : (
                topProducts.map((row) => {
                  const rate = row.totalClicks > 0 ? (row.totalPurchases / row.totalClicks) * 100 : 0;
                  return (
                    <tr key={row.productId} className="hover:bg-[#fafafa]">
                      <td className="px-4 py-3 text-sm text-slate-900 font-semibold max-w-[440px] truncate">
                        {row.product?.name || row.productId}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 capitalize">{row.product?.platform || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-900">{row.totalClicks.toLocaleString('pt-BR')}</td>
                      <td className="px-4 py-3 text-sm text-slate-900">{row.totalPurchases.toLocaleString('pt-BR')}</td>
                      <td className="px-4 py-3 text-sm text-slate-900">{rate.toFixed(2)}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {loading && (
        <div className="py-14 flex justify-center">
          <Loader2 className="animate-spin text-blue-600" size={28} />
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-semibold">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-white px-3 text-sm outline-none focus:border-[#d0d0d0]"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function InputDate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-semibold">{label}</label>
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-white px-3 text-sm outline-none focus:border-[#d0d0d0]"
      />
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ size?: number }>;
}) {
  return (
    <div className="ui-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500 font-semibold">{label}</p>
        <div className="h-8 w-8 rounded-md border border-[#e7e7e7] bg-[#f3f3f3] flex items-center justify-center text-slate-500">
          <Icon size={14} />
        </div>
      </div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function MetricLine({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ size?: number }>;
}) {
  return (
    <div className="ui-card-muted px-3 py-2.5 flex items-center justify-between">
      <div className="text-xs text-slate-600 flex items-center gap-1.5">
        {Icon ? <Icon size={13} /> : null}
        {label}
      </div>
      <div className="text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function ProgressLine({ label, value, percent }: { label: string; value: number; percent: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600 truncate max-w-[70%]">{label}</span>
        <span className="font-semibold text-slate-900">{value.toLocaleString('pt-BR')}</span>
      </div>
      <div className="h-2 rounded-full bg-[#ececec] overflow-hidden">
        <div className="h-full bg-blue-600" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </div>
    </div>
  );
}

function TimelineBars({
  data,
}: {
  data: Array<{ day: string; pageView: number; cta: number; redirects: number; purchases: number }>;
}) {
  if (!data.length) return <EmptyLine />;
  const max = Math.max(
    1,
    ...data.map((item) => Math.max(item.pageView, item.cta, item.redirects, item.purchases)),
  );
  return (
    <div className="space-y-2">
      {data.slice(-20).map((item) => (
        <div key={item.day} className="grid grid-cols-[72px_1fr] gap-2 items-center">
          <span className="text-[11px] text-slate-500">{item.day.slice(5)}</span>
          <div className="grid grid-cols-4 gap-1">
            <BarCell value={item.pageView} max={max} color="bg-slate-400" title={`PageView: ${item.pageView}`} />
            <BarCell value={item.cta} max={max} color="bg-blue-600" title={`CTA: ${item.cta}`} />
            <BarCell value={item.redirects} max={max} color="bg-emerald-600" title={`Redirect: ${item.redirects}`} />
            <BarCell value={item.purchases} max={max} color="bg-indigo-600" title={`Compras: ${item.purchases}`} />
          </div>
        </div>
      ))}
      <div className="text-[10px] text-slate-500 flex gap-3 pt-1">
        <span>PageView</span>
        <span>CTA</span>
        <span>Redirect</span>
        <span>Compra</span>
      </div>
    </div>
  );
}

function BarCell({ value, max, color, title }: { value: number; max: number; color: string; title: string }) {
  const height = Math.max(4, Math.round((value / max) * 26));
  return (
    <div className="h-8 flex items-end" title={title}>
      <div className={`w-full rounded-sm ${color}`} style={{ height }} />
    </div>
  );
}

function EmptyLine() {
  return <div className="text-sm text-slate-500 py-6 text-center">Sem dados para este recorte.</div>;
}
