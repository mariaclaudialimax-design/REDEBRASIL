import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Copy, ExternalLink, Flame, MessageCircle, Store, Ticket, TrendingUp, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BannerRenderer } from './BannerRenderer';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';

type CouponItem = {
  id: string;
  title?: string;
  description?: string;
  store?: string;
  platform?: string;
  code: string;
  discount_value?: string;
  affiliate_url?: string;
  created_at?: string;
};

const PARTNER_STORES = [
  { name: 'Shopee', logo: '/logos/shopee.png' },
  { name: 'Amazon', logo: '/logos/amazon.png' },
  { name: 'Magalu', logo: '/logos/magazine-luiza-638838771436931812.png' },
  { name: 'Kabum', logo: '/logos/kabum-638973455463617518.png' },
  { name: 'C&A', logo: '/logos/cea.png' },
];

export const Sidebar = React.memo(function Sidebar() {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [selectedCoupon, setSelectedCoupon] = useState<CouponItem | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadCoupons() {
      try {
        const response = await fetch('/api/public-coupons?featured=1&limit=3');
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'Falha ao carregar cupons.');
        setCoupons(Array.isArray(payload?.coupons) ? (payload.coupons as CouponItem[]) : []);
      } catch (error: any) {
        console.error('[Sidebar] coupon load error:', error?.message || error);
        setCoupons([]);
      }
    }

    loadCoupons();
  }, []);

  const hasCoupons = coupons.length > 0;

  const currentHasCode = useMemo(() => {
    if (!selectedCoupon) return false;
    const raw = String(selectedCoupon.code || '').trim().toUpperCase();
    return raw.length > 0 && raw !== 'ATIVAR OFERTA';
  }, [selectedCoupon]);

  const openStore = (coupon: CouponItem | null) => {
    const id = String(coupon?.id || '').trim();
    if (!id) return;
    window.open(`/api/redirect?coupon_id=${id}`, '_blank', 'noopener,noreferrer');
  };

  const copyAndOpen = async () => {
    if (!selectedCoupon) return;
    if (!currentHasCode) {
      openStore(selectedCoupon);
      return;
    }

    await navigator.clipboard.writeText(String(selectedCoupon.code || '').trim());
    setCopied(true);
    openStore(selectedCoupon);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <>
      <aside className="hidden w-full lg:flex lg:flex-col lg:gap-4">
        <section className="rounded-xl border border-emerald-200 bg-emerald-500 p-5 text-white shadow-[0_8px_18px_rgba(16,185,129,0.18)]">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <MessageCircle size={12} />
            Comunidade
          </div>
          <h3 className="display-section mt-3 text-[1.52rem] text-white">Ofertas no WhatsApp</h3>
          <p className="mt-2 text-sm text-white/90">Alertas de promo e cupom antes de esfriarem.</p>
          <button
            type="button"
            onClick={() => {
              void openWhatsappGroupDirect();
            }}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white text-[15px] font-extrabold text-emerald-600 transition-colors hover:bg-emerald-50"
          >
            Entrar no grupo
            <ArrowRight size={16} />
          </button>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ticket size={15} className="text-blue-600" />
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-800">Cupons ativos</h3>
            </div>
            <Link to="/cupons" className="text-[10px] font-bold uppercase tracking-[0.12em] text-blue-600 hover:underline">
              Ver todos
            </Link>
          </div>

          <div className="space-y-2.5">
            {hasCoupons ? (
              coupons.map((coupon) => (
                <button
                  key={coupon.id}
                  type="button"
                  onClick={() => setSelectedCoupon(coupon)}
                  className="block w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:border-blue-200 hover:bg-blue-50"
                >
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    {coupon.store || coupon.platform || 'Loja'}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[13px] font-semibold leading-tight text-slate-900">
                    {coupon.title || coupon.description || 'Cupom ativo'}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      {formatBenefit(coupon.discount_value)}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {isCodeCoupon(coupon.code) ? 'Copiar código' : 'Ativar oferta'}
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <Link
                to="/cupons"
                className="block rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Ver cupons ativos
              </Link>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Store size={15} className="text-blue-600" />
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-800">Lojas rápidas</h3>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">
            Clique em uma marca para abrir a home já filtrada pela loja.
          </p>
          <div className="grid grid-cols-1 gap-2">
            {PARTNER_STORES.map((store) => (
              <Link
                key={store.name}
                to="/"
                state={{ platform: store.name }}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 transition-colors hover:border-blue-200 hover:bg-blue-50"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={store.logo}
                    alt={store.name}
                    className="h-full w-full scale-125 object-contain"
                    loading="lazy"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">{store.name}</div>
                  <div className="text-[11px] font-medium text-slate-500">Ver ofertas dessa loja</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp size={15} className="text-red-500" />
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-800">Radar de cliques</h3>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span className="text-xs font-semibold text-slate-500">Ofertas quentes</span>
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-red-600">
                <Flame size={12} />
                24h
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span className="text-xs font-semibold text-slate-500">Atualização feed</span>
              <span className="text-xs font-extrabold text-emerald-600">agora</span>
            </div>
          </div>
        </section>

        <div className="space-y-3">
          <BannerRenderer position="sidebar" className="aspect-square rounded-xl border border-gray-100 shadow-sm" index={0} />
          <BannerRenderer position="sidebar" className="aspect-video rounded-xl border border-gray-100 shadow-sm" index={1} />
        </div>
      </aside>

      {selectedCoupon && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/45 p-3 md:items-center">
          <button className="absolute inset-0" aria-label="Fechar" onClick={() => setSelectedCoupon(null)} />

          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
            <button
              onClick={() => setSelectedCoupon(null)}
              className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500"
              aria-label="Fechar popup"
            >
              <X size={16} />
            </button>

            <div className="pr-8">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                {selectedCoupon.store || selectedCoupon.platform || 'Loja'}
              </div>
              <h4 className="mt-1 text-lg font-semibold leading-tight text-slate-900">
                {selectedCoupon.title || selectedCoupon.description || 'Cupom ativo'}
              </h4>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Benefício</div>
              <div className="mt-1 text-sm font-bold text-slate-900">{formatBenefit(selectedCoupon.discount_value)}</div>
              {currentHasCode && (
                <div className="mt-2 rounded-lg border border-[#cfe4ff] bg-[#edf5ff] px-3 py-2 font-mono text-base font-bold text-[#0a2942]">
                  {selectedCoupon.code}
                </div>
              )}
            </div>

            <button
              onClick={copyAndOpen}
              className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white ${
                copied ? 'bg-emerald-600' : 'bg-[#00bf63] hover:bg-[#00a857]'
              }`}
            >
              {currentHasCode ? (copied ? 'Copiado, abrindo loja' : 'Copiar e ir para loja') : 'Ativar oferta'}
              {currentHasCode ? <Copy size={16} /> : <ExternalLink size={16} />}
            </button>

            <button
              onClick={() => openStore(selectedCoupon)}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Abrir loja
              <ExternalLink size={15} />
            </button>
          </div>
        </div>
      )}
    </>
  );
});

function isCodeCoupon(code: string | undefined) {
  const raw = String(code || '').trim().toUpperCase();
  return raw.length > 0 && raw !== 'ATIVAR OFERTA';
}

function formatBenefit(rawValue: string | undefined) {
  const clean = String(rawValue || '').trim();
  if (!clean) return 'Oferta ativa';
  const percentMatch = clean.match(/(\d{1,3})\s*%/);
  if (percentMatch) return `${percentMatch[1]}% OFF`;
  const moneyMatch = clean.match(/R\$\s*([\d.,]+)/i);
  if (moneyMatch) return `R$ ${moneyMatch[1]}`;
  return clean;
}
