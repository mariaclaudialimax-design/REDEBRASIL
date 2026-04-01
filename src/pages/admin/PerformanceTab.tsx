import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import {
  BarChart3,
  CalendarDays,
  FileDown,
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

type DailyRow = {
  day: string;
  page_views: number;
  view_content: number;
  cta_clicks: number;
  leads: number;
  redirect_clicks: number;
  purchases: number;
  revenue: number;
  commission: number;
};

type HealthSnapshot = {
  supabase?: string;
  open_alerts?: number | null;
  rollup_last_run?: string | null;
  alert_last_run?: string | null;
  latest_rollup_day?: string | null;
  generated_at?: string;
  recent_alerts?: Array<{
    id: string;
    alert_day: string;
    severity: string;
    title: string;
    description: string;
    status: string;
    created_at: string;
  }>;
};

type SummarySnapshot = {
  pageViews: number;
  viewContent: number;
  ctaClicks: number;
  leads: number;
  uniqueUsers: number;
  redirectClicks: number;
  purchases: number;
  revenue: number;
  commission: number;
  ctr: number;
  clickToRedirectRate: number;
  redirectToPurchaseRate: number;
  avgTimeToPurchase: number;
  p50TimeToPurchase: number;
  p80TimeToPurchase: number;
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
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatLocalDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function percentile(values: number[], p: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
  return sorted[index];
}

function csvEscape(value: unknown) {
  const text = String(value ?? '');
  if (text.includes(';') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(values: unknown[]) {
  return values.map(csvEscape).join(';');
}

function formatRateDisplay(value: number, digits = 1) {
  if (!Number.isFinite(value) || value <= 0) return `0.${'0'.repeat(digits)}%`;
  if (value > 100) return `${(value / 100).toFixed(2)}x`;
  return `${value.toFixed(digits)}%`;
}

function getSupabaseEdgeBaseUrl() {
  const explicit = String((import.meta as any).env?.VITE_SUPABASE_FUNCTIONS_URL || '').trim();
  if (explicit) return explicit.replace(/\/$/, '');
  return '';
}

async function fetchAdminJsonWithFallback(pathAndQuery: string, signal?: AbortSignal) {
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const cloudflareUrl = `/api${normalizedPath}`;
  const edgeBase = getSupabaseEdgeBaseUrl();
  const edgeUrl = edgeBase ? `${edgeBase}${normalizedPath}` : '';

  const tryParse = async (response: Response) => {
    const payload = await response.json().catch(() => ({}));
    return { response, payload };
  };

  let firstError: any = null;
  try {
    const cfResponse = await fetch(cloudflareUrl, { cache: 'no-store', signal });
    const { response, payload } = await tryParse(cfResponse);
    if (response.ok && payload?.success !== false) {
      return payload;
    }
    firstError = new Error(payload?.error || `Falha em ${cloudflareUrl} (HTTP ${response.status}).`);
  } catch (err) {
    firstError = err;
  }

  if (!edgeUrl) {
    throw firstError || new Error(`Falha ao carregar ${cloudflareUrl}.`);
  }

  const session = await supabase.auth.getSession();
  const accessToken = session?.data?.session?.access_token || '';
  const edgeHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) edgeHeaders.Authorization = `Bearer ${accessToken}`;
  const anonKey = String((import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '');
  if (anonKey) edgeHeaders.apikey = anonKey;

  const edgeResponse = await fetch(edgeUrl, {
    cache: 'no-store',
    signal,
    headers: edgeHeaders,
  });
  const { response, payload } = await tryParse(edgeResponse);
  if (response.ok && payload?.success !== false) {
    return payload;
  }
  throw new Error(
    payload?.error ||
      firstError?.message ||
      `Falha ao carregar ${normalizedPath} em Cloudflare e Supabase Edge.`,
  );
}

const MAX_PRODUCT_LOOKUP_IDS = 1500;
const REQUEST_TIMEOUT_MS = 12000;

function getQueryLimitByPreset(preset: DatePreset) {
  switch (preset) {
    case '24h':
      return 1500;
    case '7d':
      return 2500;
    case '30d':
      return 3500;
    case '90d':
      return 4500;
    case 'custom':
    default:
      return 3000;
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

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMessage: string,
  onTimeout?: () => void,
): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      onTimeout?.();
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
  const [detailedMode, setDetailedMode] = useState(true);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [clicks, setClicks] = useState<ClickRow[]>([]);
  const [conversions, setConversions] = useState<ConversionRow[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyRow[]>([]);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [productsById, setProductsById] = useState<Record<string, ProductLite>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [fallbackSummary, setFallbackSummary] = useState<SummarySnapshot | null>(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const activeControllersRef = useRef<AbortController[]>([]);
  const periodOptions: DatePreset[] = ['24h', '7d', '30d', '90d', 'custom'];

  const { start, end } = useMemo(() => getWindowFromPreset(preset, fromDate, toDate), [preset, fromDate, toDate]);

  function formatDateInput(date: Date) {
    return formatLocalDateKey(date);
  }

  function applyCustomRange(days: number) {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 86400000);
    setPreset('custom');
    setFromDate(formatDateInput(startDate));
    setToDate(formatDateInput(endDate));
  }

  function applyTodayRange() {
    const today = formatDateInput(new Date());
    setPreset('custom');
    setFromDate(today);
    setToDate(today);
  }

  useEffect(() => {
    fetchAnalytics();

    return () => {
      // Evita requisição pendurada ao trocar de aba/rota.
      activeControllersRef.current.forEach((controller) => controller.abort());
      activeControllersRef.current = [];
    };
  }, [preset, fromDate, toDate]);

  useEffect(() => {
    if (sourceFilter !== 'all' || platformFilter !== 'all') {
      setDetailedMode(true);
    }
  }, [sourceFilter, platformFilter]);

  useEffect(() => {
    fetchHealth();
  }, []);

  async function fetchHealth() {
    try {
      const response = await fetch('/api/admin-health', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      setHealth(payload);
    } catch {
      setHealth(null);
    }
  }

  async function fetchAnalytics() {
    // Cancela requisições anteriores quando o usuário muda filtro rápido.
    activeControllersRef.current.forEach((controller) => controller.abort());
    activeControllersRef.current = [];

    setLoading(true);
    setErrorMessage(null);
    setWarningMessage(null);
    setFallbackSummary(null);
    setIsTruncated(false);

    try {
      const startIso = start.toISOString();
      const endIso = end.toISOString();
      const startDay = formatLocalDateKey(start);
      const endDay = formatLocalDateKey(end);
      const queryLimit = detailedMode ? getQueryLimitByPreset(preset) : 0;
      const warnings: string[] = [];
      const shouldLoadDetailed = detailedMode || sourceFilter !== 'all' || platformFilter !== 'all';

      const dailyController = new AbortController();
      activeControllersRef.current.push(dailyController);

      const dailyQuery = supabase
        .from('analytics_daily')
        .select('day,page_views,view_content,cta_clicks,leads,redirect_clicks,purchases,revenue,commission')
        .gte('day', startDay)
        .lte('day', endDay)
        .order('day', { ascending: true })
        .limit(370)
        .abortSignal(dailyController.signal);

      let eventsData: EventRow[] | null = [];
      let clicksData: ClickRow[] | null = [];
      let conversionsData: ConversionRow[] | null = [];
      let eventsErr: any = null;
      let clicksErr: any = null;
      let convErr: any = null;
      let dailyData: DailyRow[] | null = [];
      let dailyErr: any = null;

      if (shouldLoadDetailed) {
        const eventsController = new AbortController();
        const clicksController = new AbortController();
        const conversionsController = new AbortController();
        activeControllersRef.current.push(eventsController, clicksController, conversionsController);

        const eventsQuery = fetchAdminJsonWithFallback(
          `/admin-events?from=${encodeURIComponent(startIso)}&to=${encodeURIComponent(endIso)}&limit=${queryLimit}`,
          eventsController.signal,
        );

        const clicksQuery = fetchAdminJsonWithFallback(
          `/admin-clicks?from=${encodeURIComponent(startIso)}&to=${encodeURIComponent(endIso)}&limit=${queryLimit}`,
          clicksController.signal,
        );

        const conversionQuery = supabase
          .from('shopee_conversions')
          .select('order_id,actual_amount,commission_amount,sub_id1,product_name,checkout_time,created_at,checkout_status,order_status,purchase_sent')
          .gte('created_at', startIso)
          .lte('created_at', endIso)
          .order('created_at', { ascending: false })
          .limit(queryLimit)
          .abortSignal(conversionsController.signal);

        const result = await withTimeout(
          Promise.all([eventsQuery, clicksQuery, conversionQuery, dailyQuery]),
          REQUEST_TIMEOUT_MS,
          'Monitoramento demorou demais para responder. Tente um período menor.',
          () => {
            activeControllersRef.current.forEach((controller) => controller.abort());
          },
        );
        const eventsPayload = (result[0] || {}) as any;
        const clicksPayload = (result[1] || {}) as any;
        eventsData = (eventsPayload?.data || []) as EventRow[];
        clicksData = (clicksPayload?.data || []) as ClickRow[];
        eventsErr = eventsPayload?.success === false ? { message: eventsPayload?.error || 'Falha ao carregar events.' } : null;
        clicksErr = clicksPayload?.success === false ? { message: clicksPayload?.error || 'Falha ao carregar clicks_tracking.' } : null;
        conversionsData = result[2].data as ConversionRow[] | null;
        convErr = result[2].error;
        dailyData = result[3].data as DailyRow[] | null;
        dailyErr = result[3].error;
      } else {
        const result = await withTimeout(
          Promise.all([dailyQuery]),
          REQUEST_TIMEOUT_MS,
          'Monitoramento demorou demais para responder. Tente um período menor.',
          () => {
            activeControllersRef.current.forEach((controller) => controller.abort());
          },
        );
        dailyData = result[0].data as DailyRow[] | null;
        dailyErr = result[0].error;
      }

      let eventRows = ((eventsData as EventRow[]) || []) as EventRow[];
      let clickRows = (clicksData || []) as ClickRow[];
      let conversionRows = (conversionsData || []) as ConversionRow[];
      let dayRows = (dailyData || []) as DailyRow[];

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

      if (dailyErr) {
        if (!isMissingTableError(dailyErr, 'analytics_daily')) {
          warnings.push('Falha ao carregar agregado diário. Painel seguirá com cálculo em tempo real.');
        }
        dayRows = [];
      }

      const todayKey = formatLocalDateKey(new Date());
      const includesToday = startDay <= todayKey && todayKey <= endDay;
      const missingToday = includesToday && !dayRows.some((row) => row.day === todayKey);
      const needRealtimeFallback = !shouldLoadDetailed && (dayRows.length === 0 || missingToday);

      if (needRealtimeFallback) {
        const fallbackController = new AbortController();
        activeControllersRef.current.push(fallbackController);
        warnings.push('Agregado diário parcial. Exibindo complemento em tempo real.');

        const fallbackStartIso =
          dayRows.length === 0
            ? startIso
            : new Date(`${todayKey}T00:00:00`).toISOString();

        const [pageViewsResp, viewContentResp, ctaResp, leadResp, redirectsResp, purchaseResp] = await withTimeout(
          Promise.all([
            supabase
              .from('events')
              .select('event_type', { count: 'exact', head: true })
              .eq('event_type', 'page_view')
              .gte('created_at', fallbackStartIso)
              .lte('created_at', endIso)
              .abortSignal(fallbackController.signal),
            supabase
              .from('events')
              .select('event_type', { count: 'exact', head: true })
              .eq('event_type', 'view')
              .gte('created_at', fallbackStartIso)
              .lte('created_at', endIso)
              .abortSignal(fallbackController.signal),
            supabase
              .from('events')
              .select('event_type', { count: 'exact', head: true })
              .eq('event_type', 'click')
              .gte('created_at', fallbackStartIso)
              .lte('created_at', endIso)
              .abortSignal(fallbackController.signal),
            supabase
              .from('events')
              .select('event_type', { count: 'exact', head: true })
              .eq('event_type', 'lead')
              .gte('created_at', fallbackStartIso)
              .lte('created_at', endIso)
              .abortSignal(fallbackController.signal),
            fetchAdminJsonWithFallback(
              `/admin-clicks?from=${encodeURIComponent(fallbackStartIso)}&to=${encodeURIComponent(endIso)}&count_only=1`,
              fallbackController.signal,
            ),
            supabase
              .from('shopee_conversions')
              .select('actual_amount,commission_amount', { count: 'exact' })
              .eq('purchase_sent', true)
              .gte('created_at', fallbackStartIso)
              .lte('created_at', endIso)
              .limit(2000)
              .abortSignal(fallbackController.signal),
          ]),
          REQUEST_TIMEOUT_MS,
          'Resumo em tempo real demorou demais para responder.',
          () => {
            activeControllersRef.current.forEach((controller) => controller.abort());
          },
        );

        const pageViews = Number(pageViewsResp.count || 0);
        const viewContent = Number(viewContentResp.count || 0);
        const ctaClicks = Number(ctaResp.count || 0);
        const leads = Number(leadResp.count || 0);
        const redirectsPayload = (redirectsResp || {}) as any;
        const redirectClicks = redirectsPayload?.success === false ? 0 : Number(redirectsPayload?.count || 0);
        if (redirectsPayload?.success === false) {
          warnings.push('Não foi possível carregar contagem de redirects em tempo real.');
        }
        const purchaseRows = (purchaseResp.data || []) as Array<{ actual_amount: number | null; commission_amount: number | null }>;
        const purchases = Number(purchaseResp.count || purchaseRows.length || 0);
        const revenue = purchaseRows.reduce((sum, row) => sum + Number(row.actual_amount || 0), 0);
        const commission = purchaseRows.reduce((sum, row) => sum + Number(row.commission_amount || 0), 0);

        const realtimeSnapshot = {
          pageViews,
          viewContent,
          ctaClicks,
          leads,
          uniqueUsers: 0,
          redirectClicks,
          purchases,
          revenue,
          commission,
          ctr: pageViews > 0 ? (ctaClicks / pageViews) * 100 : 0,
          clickToRedirectRate: ctaClicks > 0 ? (redirectClicks / ctaClicks) * 100 : 0,
          redirectToPurchaseRate: redirectClicks > 0 ? (purchases / redirectClicks) * 100 : 0,
          avgTimeToPurchase: 0,
          p50TimeToPurchase: 0,
          p80TimeToPurchase: 0,
        };

        if (dayRows.length === 0) {
          setFallbackSummary(realtimeSnapshot);
        } else if (missingToday) {
          dayRows = [
            ...dayRows.filter((row) => row.day !== todayKey),
            {
              day: todayKey,
              page_views: pageViews,
              view_content: viewContent,
              cta_clicks: ctaClicks,
              leads,
              redirect_clicks: redirectClicks,
              purchases,
              revenue,
              commission,
            },
          ].sort((a, b) => a.day.localeCompare(b.day));
        }
      }

      setEvents(eventRows);
      setClicks(clickRows);
      setConversions(conversionRows);
      setDailyRows(dayRows);
      const reachedLimit = shouldLoadDetailed
        ? eventRows.length >= queryLimit || clickRows.length >= queryLimit || conversionRows.length >= queryLimit
        : false;
      setIsTruncated(reachedLimit);
      if (reachedLimit) {
        warnings.push(
          `Para manter o painel rápido, o monitoramento limita até ${queryLimit.toLocaleString(
            'pt-BR',
          )} registros por fonte neste período.`,
        );
      }

      const productIds = new Set<string>();
      if (shouldLoadDetailed) {
        eventRows.forEach((event) => {
          if (event.product_id) productIds.add(event.product_id);
        });
        clickRows.forEach((click) => {
          if (click.product_id) productIds.add(click.product_id);
        });
      }

      const ids = shouldLoadDetailed ? Array.from(productIds).slice(0, MAX_PRODUCT_LOOKUP_IDS) : [];
      if (shouldLoadDetailed && productIds.size > MAX_PRODUCT_LOOKUP_IDS) {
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
        setWarningMessage(warnings.join(' '));
      }
      fetchHealth();
    } catch (err: any) {
      console.error('[PerformanceTab] analytics error:', err);
      if (String(err?.name || '') === 'AbortError') {
        setErrorMessage('Consulta cancelada ao trocar de filtro/aba. Tente novamente.');
      } else if (String(err?.message || '').toLowerCase().includes('failed to fetch')) {
        setErrorMessage('Falha de rede ao buscar analytics. Verifique se /api/admin-events e /api/admin-clicks estão publicados no ambiente.');
      } else {
        setErrorMessage(err?.message || 'Erro ao carregar dados de analytics.');
      }
    } finally {
      activeControllersRef.current.forEach((controller) => controller.abort());
      activeControllersRef.current = [];
      setLoading(false);
    }
  }

  async function runMaintenance(endpoint: '/api/analytics-rollup' | '/api/analytics-alerts') {
    try {
      setMaintenanceLoading(true);
      await fetch(endpoint, { method: 'POST' });
      await fetchAnalytics();
      await fetchHealth();
    } finally {
      setMaintenanceLoading(false);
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
    if (fallbackSummary) {
      return fallbackSummary;
    }

    const canUseDailyRollup = sourceFilter === 'all' && platformFilter === 'all' && dailyRows.length > 0;
    if (canUseDailyRollup) {
      const pageViews = dailyRows.reduce((sum, row) => sum + Number(row.page_views || 0), 0);
      const viewContent = dailyRows.reduce((sum, row) => sum + Number(row.view_content || 0), 0);
      const ctaClicks = dailyRows.reduce((sum, row) => sum + Number(row.cta_clicks || 0), 0);
      const leads = dailyRows.reduce((sum, row) => sum + Number(row.leads || 0), 0);
      const redirectClicks = dailyRows.reduce((sum, row) => sum + Number(row.redirect_clicks || 0), 0);
      const purchases = dailyRows.reduce((sum, row) => sum + Number(row.purchases || 0), 0);
      const revenue = dailyRows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
      const commission = dailyRows.reduce((sum, row) => sum + Number(row.commission || 0), 0);

      return {
        pageViews,
        viewContent,
        ctaClicks,
        leads,
        uniqueUsers: 0,
        redirectClicks,
        purchases,
        revenue,
        commission,
        ctr: pageViews > 0 ? (ctaClicks / pageViews) * 100 : 0,
        clickToRedirectRate: ctaClicks > 0 ? (redirectClicks / ctaClicks) * 100 : 0,
        redirectToPurchaseRate: redirectClicks > 0 ? (purchases / redirectClicks) * 100 : 0,
        avgTimeToPurchase: 0,
        p50TimeToPurchase: 0,
        p80TimeToPurchase: 0,
      };
    }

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
  }, [filteredEvents, filteredClicks, filteredConversions, conversionBySubId, sourceFilter, platformFilter, dailyRows, fallbackSummary]);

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
    if (sourceFilter === 'all' && platformFilter === 'all' && dailyRows.length > 0) {
      return dailyRows.map((row) => ({
        day: row.day,
        pageView: Number(row.page_views || 0),
        cta: Number(row.cta_clicks || 0),
        redirects: Number(row.redirect_clicks || 0),
        purchases: Number(row.purchases || 0),
      }));
    }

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
  }, [filteredEvents, filteredClicks, filteredConversions, sourceFilter, platformFilter, dailyRows]);

  const topProducts = useMemo(() => {
    const clicksByProduct = new Map<string, number>();
    const viewsByProduct = new Map<string, number>();
    filteredEvents
      .filter((event) => event.event_type === 'click' && event.product_id)
      .forEach((event) => {
        const productId = event.product_id as string;
        clicksByProduct.set(productId, (clicksByProduct.get(productId) || 0) + 1);
      });
    filteredEvents
      .filter((event) => event.event_type === 'view' && event.product_id)
      .forEach((event) => {
        const productId = event.product_id as string;
        viewsByProduct.set(productId, (viewsByProduct.get(productId) || 0) + 1);
      });

    const purchasesByProduct = new Map<string, number>();
    filteredClicks.forEach((click) => {
      if (!click.product_id || !click.shopee_subid) return;
      const hasPurchase = conversionBySubId.has(click.shopee_subid);
      if (!hasPurchase) return;
      purchasesByProduct.set(click.product_id, (purchasesByProduct.get(click.product_id) || 0) + 1);
    });

    const productIds = new Set<string>([
      ...Array.from(clicksByProduct.keys()),
      ...Array.from(viewsByProduct.keys()),
      ...Array.from(purchasesByProduct.keys()),
    ]);

    return Array.from(productIds.values())
      .map((productId) => {
        const totalClicks = clicksByProduct.get(productId) || 0;
        const totalViews = viewsByProduct.get(productId) || 0;
        const totalEngagement = totalClicks > 0 ? totalClicks : totalViews;
        return {
        productId,
        totalViews,
        totalClicks,
        totalEngagement,
        totalPurchases: purchasesByProduct.get(productId) || 0,
        product: productsById[productId],
      };
      })
      .sort((a, b) => {
        if (b.totalEngagement !== a.totalEngagement) return b.totalEngagement - a.totalEngagement;
        return b.totalPurchases - a.totalPurchases;
      })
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

  const formatInt = (value: number) => value.toLocaleString('pt-BR');
  const formatPercent = (value: number) => `${value.toFixed(2)}%`;
  const formatMoney = (value: number) =>
    `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  function handleExportCsv() {
    const lines: string[] = [];
    const windowLabel = `${start.toLocaleDateString('pt-BR')} - ${end.toLocaleDateString('pt-BR')}`;
    const nowLabel = new Date().toLocaleString('pt-BR');
    const fromLabel = formatLocalDateKey(start);
    const toLabel = formatLocalDateKey(end);

    lines.push(csvRow(['Relatório', 'Monitoramento Operacional']));
    lines.push(csvRow(['Gerado em', nowLabel]));
    lines.push(csvRow(['Janela', windowLabel]));
    lines.push(csvRow(['Origem', sourceFilter]));
    lines.push(csvRow(['Plataforma', platformFilter]));
    lines.push('');

    lines.push(csvRow(['Resumo', 'Valor']));
    lines.push(csvRow(['Page Views', formatInt(summary.pageViews)]));
    lines.push(csvRow(['Cliques CTA', formatInt(summary.ctaClicks)]));
    lines.push(csvRow(['Cliques Redirect', formatInt(summary.redirectClicks)]));
    lines.push(csvRow(['Compras', formatInt(summary.purchases)]));
    lines.push(csvRow(['Leads', formatInt(summary.leads)]));
    lines.push(csvRow(['Usuários únicos', formatInt(summary.uniqueUsers)]));
    lines.push(csvRow(['CTR', formatPercent(summary.ctr)]));
    lines.push(csvRow(['CTA > Redirect', formatPercent(summary.clickToRedirectRate)]));
    lines.push(csvRow(['Redirect > Compra', formatPercent(summary.redirectToPurchaseRate)]));
    lines.push(csvRow(['Receita', formatMoney(summary.revenue)]));
    lines.push(csvRow(['Comissão', formatMoney(summary.commission)]));
    lines.push(csvRow(['Tempo médio compra (min)', summary.avgTimeToPurchase.toFixed(1)]));
    lines.push(csvRow(['P50 compra (min)', summary.p50TimeToPurchase.toFixed(1)]));
    lines.push(csvRow(['P80 compra (min)', summary.p80TimeToPurchase.toFixed(1)]));
    lines.push('');

    lines.push(csvRow(['Timeline diário']));
    lines.push(csvRow(['Dia', 'PageView', 'CTA', 'Redirect', 'Compras']));
    timeline.forEach((item) => {
      lines.push(csvRow([item.day, item.pageView, item.cta, item.redirects, item.purchases]));
    });
    lines.push('');

    lines.push(csvRow(['Top produtos']));
    lines.push(csvRow(['Produto', 'Plataforma', 'CTA/Visitas', 'Compras atribuídas', 'Taxa']));
    topProducts.forEach((row) => {
      const rate = row.totalEngagement > 0 ? (row.totalPurchases / row.totalEngagement) * 100 : 0;
      lines.push(
        csvRow([
          row.product?.name || row.productId,
          row.product?.platform || '-',
          `${row.totalClicks}/${row.totalViews}`,
          row.totalPurchases,
          formatPercent(rate),
        ]),
      );
    });
    lines.push('');

    lines.push(csvRow(['Origem de tráfego']));
    lines.push(csvRow(['Origem', 'Eventos']));
    sourceBreakdown.forEach((row) => lines.push(csvRow([row.source, row.count])));
    lines.push('');

    lines.push(csvRow(['Localização dos cliques']));
    lines.push(csvRow(['Localização', 'Cliques']));
    topRegions.forEach((row) => lines.push(csvRow([row.location, row.total])));
    lines.push('');

    lines.push(csvRow(['Observação']));
    lines.push(csvRow(['Este CSV reflete os filtros e a janela ativos no momento da exportação.']));

    const csvContent = `\uFEFF${lines.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `monitoramento_${fromLabel}_${toLabel}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="ui-badge-accent inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]">
              <BarChart3 size={12} />
              Analytics Operacional
            </div>
            <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">
              Controle completo de tráfego, cliques e compras
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={fetchAnalytics} className="ui-btn-secondary px-3 py-2 text-xs">
              Atualizar agora
            </button>
            <button onClick={handleExportCsv} className="ui-btn-secondary px-3 py-2 text-xs">
              <FileDown size={12} />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="space-y-1 md:col-span-3">
            <label className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-semibold">Período rápido</label>
            <div className="ui-card-muted p-1.5 flex flex-wrap gap-1.5">
              {periodOptions.map((option) => (
                <button
                  key={option}
                  onClick={() => setPreset(option)}
                  className={`px-2.5 py-1.5 rounded-md text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    preset === option
                      ? 'bg-[var(--color-cta)] text-white border border-[var(--color-cta)]'
                      : 'bg-white border border-[#e7e7e7] text-slate-600 hover:bg-[#f7f7f7]'
                  }`}
                >
                  {option === 'custom' ? 'Personalizado' : option}
                </button>
              ))}
            </div>
          </div>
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
          <div
            className="ui-card-muted px-3 py-2 text-xs cursor-pointer hover:bg-[#f7f7f7]"
            onClick={() => setPreset('custom')}
            title="Clique para selecionar um intervalo personalizado"
          >
            <div className="text-slate-500 uppercase tracking-[0.12em] font-semibold">Janela ativa</div>
            <div className="mt-1 text-slate-900 font-semibold flex items-center gap-1.5">
              <CalendarDays size={13} />
              {start.toLocaleDateString('pt-BR')} - {end.toLocaleDateString('pt-BR')}
            </div>
            {preset !== 'custom' && (
              <div className="mt-1 text-[10px] text-[var(--color-cta-dark)] font-semibold uppercase tracking-[0.12em]">
                Clique para selecionar datas
              </div>
            )}
          </div>
        </div>

        {preset === 'custom' && (
          <div className="ui-card-muted p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-semibold">
                Intervalo personalizado
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={applyTodayRange} className="ui-btn-secondary px-2 py-1 text-[11px]">
                  Hoje
                </button>
                <button type="button" onClick={() => applyCustomRange(7)} className="ui-btn-secondary px-2 py-1 text-[11px]">
                  7 dias
                </button>
                <button type="button" onClick={() => applyCustomRange(30)} className="ui-btn-secondary px-2 py-1 text-[11px]">
                  30 dias
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <InputDate label="De" value={fromDate} onChange={setFromDate} />
            <InputDate label="Até" value={toDate} onChange={setToDate} />
          </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-3">
        <div className="ui-card p-4 xl:col-span-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-slate-900">Saúde do sistema</h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => runMaintenance('/api/analytics-rollup')}
                className="ui-btn-secondary px-3 py-1.5 text-xs"
                disabled={maintenanceLoading}
              >
                Rodar agregação
              </button>
              <button
                onClick={() => runMaintenance('/api/analytics-alerts')}
                className="ui-btn-secondary px-3 py-1.5 text-xs"
                disabled={maintenanceLoading}
              >
                Verificar alertas
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
            <MetricLine label="Banco de Dados" value={health?.supabase === 'ok' ? 'Online' : 'Checar'} />
            <MetricLine label="Alertas abertos" value={String(health?.open_alerts ?? '-')} />
            <MetricLine
              label="Último rollup"
              value={health?.rollup_last_run ? new Date(health.rollup_last_run).toLocaleString('pt-BR') : '-'}
            />
            <MetricLine
              label="Último dia agregado"
              value={health?.latest_rollup_day ? String(health.latest_rollup_day) : '-'}
            />
          </div>
          <div className="mt-3 space-y-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500 font-semibold">Alertas recentes</p>
            {!health?.recent_alerts?.length ? (
              <div className="ui-card-muted px-3 py-2 text-xs text-slate-500">Sem alertas recentes.</div>
            ) : (
              health.recent_alerts.map((alert) => (
                <div key={alert.id} className="ui-card-muted px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{alert.title}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] ${
                        alert.severity === 'critical'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {alert.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{alert.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="ui-card p-4 border border-red-200 bg-red-50 text-sm text-red-700">{errorMessage}</div>
      )}
      {!errorMessage && warningMessage && (
        <div className="ui-card p-4 border border-amber-200 bg-amber-50 text-sm text-amber-800">{warningMessage}</div>
      )}
      {!errorMessage && isTruncated && (
        <div className="ui-card p-3 border border-amber-200 bg-amber-50 text-xs text-amber-800">
          Exibição parcial para manter o painel estável. Para precisão total, reduza o período.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Page Views" value={summary.pageViews.toLocaleString('pt-BR')} icon={Users} sub={`${summary.uniqueUsers.toLocaleString('pt-BR')} usuários únicos`} />
        <KpiCard label="Cliques no CTA" value={summary.ctaClicks.toLocaleString('pt-BR')} icon={MousePointerClick} sub={`CTR: ${formatRateDisplay(summary.ctr, 1)}`} />
        <KpiCard label="Cliques no Redirect" value={summary.redirectClicks.toLocaleString('pt-BR')} icon={TrendingUp} sub={`Relação CTA > Redirect: ${formatRateDisplay(summary.clickToRedirectRate, 1)}`} />
        <KpiCard label="Compras Shopee" value={summary.purchases.toLocaleString('pt-BR')} icon={ShoppingBag} sub={`Redirect > Compra: ${formatRateDisplay(summary.redirectToPurchaseRate, 2)}`} />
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
                <th className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-slate-400 font-semibold">CTA/Visitas</th>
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
                  const rate = row.totalEngagement > 0 ? (row.totalPurchases / row.totalEngagement) * 100 : 0;
                  return (
                    <tr key={row.productId} className="hover:bg-[#fafafa]">
                      <td className="px-4 py-3 text-sm text-slate-900 font-semibold max-w-[440px] truncate">
                        {row.product?.name || row.productId}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 capitalize">{row.product?.platform || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-900">
                        {row.totalClicks.toLocaleString('pt-BR')} / {row.totalViews.toLocaleString('pt-BR')}
                      </td>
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
          <Loader2 className="animate-spin text-[var(--color-cta)]" size={28} />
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
        <div className="h-full bg-[var(--color-cta)]" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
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
            <BarCell value={item.cta} max={max} color="bg-[var(--color-cta)]" title={`CTA: ${item.cta}`} />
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
