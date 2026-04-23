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
      <aside className="hidden w-full lg:flex lg:flex-col lg:gap-6">
        {/* WHATSAPP CALLOUT */}
        <section className="rounded-lg border border-slate-900 bg-slate-900 p-6 text-white shadow-xl shadow-slate-900/10">
          <div className="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest border border-white/10">
            <MessageCircle size={12} />
            COMUNIDADE
          </div>
          <h3 className="text-xl font-bold mt-4 tracking-tight">Ofertas no WhatsApp</h3>
          <p className="mt-2 text-xs text-slate-400 font-medium">Receba alertas em primeira mão e não perca nenhuma oferta.</p>
          <button
            type="button"
            onClick={() => {
              void openWhatsappGroupDirect();
            }}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-white text-[11px] font-bold uppercase tracking-widest text-slate-900 hover:bg-slate-50 transition-colors"
          >
            Entrar Agora
            <ArrowRight size={14} />
          </button>
        </section>

        {/* FEATURED COUPONS */}
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket size={16} className="text-slate-900" />
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-900">Cupons Ativos</h3>
            </div>
            <Link to="/cupons" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors">
              Ver Todos
            </Link>
          </div>

          <div className="space-y-3">
            {hasCoupons ? (
              coupons.map((coupon) => (
                <button
                  key={coupon.id}
                  type="button"
                  onClick={() => setSelectedCoupon(coupon)}
                  className="block w-full rounded-md border border-slate-100 bg-slate-50 p-4 text-left transition-all hover:border-slate-300 hover:bg-white"
                >
                  <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                    {coupon.store || coupon.platform || 'Loja'}
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-bold text-slate-900 leading-tight">
                    {coupon.title || coupon.description || 'Cupom ativo'}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">
                      {formatBenefit(coupon.discount_value)}
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest group-hover:text-slate-900">
                       Pegar
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <Link
                to="/cupons"
                className="block p-4 text-center rounded border border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:bg-slate-50"
              >
                Ver cupons disponíveis
              </Link>
            )}
          </div>
        </section>

        {/* TOP STORES */}
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-2">
            <Store size={16} className="text-slate-900" />
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-900">Lojas em Destaque</h3>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {PARTNER_STORES.map((store) => (
              <Link
                key={store.name}
                to="/"
                state={{ platform: store.name }}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="flex items-center gap-4 rounded-md border border-slate-50 bg-slate-50 p-3 transition-all hover:border-slate-200 hover:bg-white"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-slate-100 bg-white p-1.5">
                  <img
                    src={store.logo}
                    alt={store.name}
                    className="h-full w-full object-contain"
                    loading="lazy"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{store.name}</div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Ver Ofertas</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* RADAR */}
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp size={16} className="text-rose-500" />
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-900">Radar Rede Brasil</h3>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status Feed</span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 uppercase tracking-widest">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                AO VIVO
              </span>
            </div>
            <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Ofertas Quentes</span>
              <span className="text-[10px] font-bold text-rose-500 uppercase tracking-widest flex items-center gap-1">
                <Flame size={12} /> +45 HOJE
              </span>
            </div>
          </div>
        </section>

        <div className="space-y-4">
          <BannerRenderer position="sidebar" className="aspect-square rounded-lg border border-slate-100 shadow-sm" index={0} />
          <BannerRenderer position="sidebar" className="aspect-video rounded-lg border border-slate-100 shadow-sm" index={1} />
        </div>
      </aside>

      {/* COUPON POPUP */}
      {selectedCoupon && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="relative w-full max-w-sm rounded-xl bg-white p-10 shadow-2xl text-center space-y-8"
          >
            <button
              onClick={() => setSelectedCoupon(null)}
              className="absolute right-5 top-5 text-slate-300 hover:text-slate-900"
            >
              <X size={20} />
            </button>

            <div className="space-y-3">
               <div className="w-16 h-16 bg-slate-50 rounded-xl mx-auto flex items-center justify-center text-slate-400 border border-slate-100">
                  <Ticket size={32} />
               </div>
               <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {selectedCoupon.store || selectedCoupon.platform || 'Loja'}
               </div>
               <h4 className="text-xl font-bold text-slate-900 leading-tight">
                  {selectedCoupon.title || selectedCoupon.description || 'Cupom ativo'}
               </h4>
            </div>

            <div className="bg-slate-50 rounded-lg p-6 space-y-4 border border-slate-100">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Desconto Disponível</div>
              <div className="text-3xl font-black text-slate-900 tracking-tight">{formatBenefit(selectedCoupon.discount_value)}</div>
              {currentHasCode && (
                <div className="mt-4 p-4 bg-white border border-slate-200 rounded text-xl font-black text-slate-900 tracking-widest uppercase">
                  {selectedCoupon.code}
                </div>
              )}
            </div>

            <button
              onClick={copyAndOpen}
              className={`w-full h-12 rounded-md text-[11px] font-bold uppercase tracking-widest text-white shadow-xl transition-all ${
                copied ? 'bg-emerald-600' : 'bg-slate-900 hover:bg-slate-800 shadow-slate-900/10'
              }`}
            >
              {currentHasCode ? (copied ? 'Copiado!' : 'Copiar e Abrir Loja') : 'Ativar Oferta'}
            </button>
          </motion.div>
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
  if (!clean) return 'CUPOM';
  const percentMatch = clean.match(/(\d{1,3})\s*%/);
  if (percentMatch) return `${percentMatch[1]}% OFF`;
  const moneyMatch = clean.match(/R\$\s*([\d.,]+)/i);
  if (moneyMatch) return `R$ ${moneyMatch[1]}`;
  return clean.toUpperCase();
}
