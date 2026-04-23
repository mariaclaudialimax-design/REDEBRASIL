import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Copy, ExternalLink, MessageCircle, Store, Ticket, TrendingUp, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BannerRenderer } from './BannerRenderer';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';
import { motion } from 'motion/react';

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
      <aside className="hidden w-full lg:flex lg:flex-col lg:gap-12">
        {/* WHATSAPP CALLOUT - Prestige Style */}
        <section className="bg-black p-8 text-white">
          <div className="flex items-center gap-3 text-[8px] font-bold uppercase tracking-[0.4em] opacity-40">
            <MessageCircle size={10} /> Canal de Elite
          </div>
          <h3 className="text-2xl font-black mt-6 uppercase leading-tight tracking-tighter">O Clube dos Membros VIP.</h3>
          <p className="mt-4 text-[10px] text-slate-500 font-bold uppercase tracking-widest leading-relaxed">Alertas imediatos do topo do mercado.</p>
          <button
            type="button"
            onClick={() => {
              void openWhatsappGroupDirect();
            }}
            className="mt-8 h-12 w-full bg-white text-black text-[10px] font-bold uppercase tracking-[0.2em] hover:bg-amber-700 hover:text-white transition-all"
          >
            Entrar Agora
          </button>
        </section>

        {/* FEATURED COUPONS */}
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-black pb-4">
            <div className="flex items-center gap-3">
              <Ticket size={16} className="text-black" />
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-black">Cupons de Elite</h3>
            </div>
            <Link to="/cupons" className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300 hover:text-black transition-colors">
              Todos
            </Link>
          </div>

          <div className="space-y-6">
            {hasCoupons ? (
              coupons.map((coupon) => (
                <button
                  key={coupon.id}
                  type="button"
                  onClick={() => setSelectedCoupon(coupon)}
                  className="block w-full text-left group"
                >
                  <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-300 group-hover:text-amber-800 transition-colors">
                    {coupon.store || coupon.platform || 'Loja'}
                  </div>
                  <div className="mt-2 text-sm font-black text-black uppercase leading-tight group-hover:translate-x-1 transition-transform">
                    {coupon.title || coupon.description || 'Cupom ativo'}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-50 pt-4">
                    <span className="text-[10px] font-bold text-black tracking-widest uppercase">
                      {formatBenefit(coupon.discount_value)}
                    </span>
                    <ArrowRight size={14} className="text-slate-200 group-hover:text-black transition-colors" />
                  </div>
                </button>
              ))
            ) : null}
          </div>
        </section>

        {/* RADAR */}
        <section className="bg-slate-50 p-8 space-y-6">
          <div className="flex items-center gap-3">
            <TrendingUp size={16} className="text-black" />
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-black">Radar de Elite</h3>
          </div>
          <div className="space-y-4">
            <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest">
              <span className="text-slate-400">Status do Feed</span>
              <span className="text-black">Ativo agora</span>
            </div>
            <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest">
              <span className="text-slate-400">Qualidade</span>
              <span className="text-amber-800">Verificado</span>
            </div>
          </div>
        </section>

        <div className="space-y-12">
          <BannerRenderer position="sidebar" className="aspect-square grayscale hover:grayscale-0 transition-all duration-700" index={0} />
          <BannerRenderer position="sidebar" className="aspect-video grayscale hover:grayscale-0 transition-all duration-700" index={1} />
        </div>
      </aside>

      {/* POPUP - Prestige Style */}
      {selectedCoupon && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-md p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-md bg-white p-12 text-center space-y-10"
          >
            <button onClick={() => setSelectedCoupon(null)} className="absolute right-6 top-6 text-slate-300 hover:text-black">
              <X size={24} />
            </button>

            <div className="space-y-4">
               <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-800">Elite Privilege</div>
               <h4 className="text-2xl font-black text-black uppercase leading-none tracking-tighter">
                  {selectedCoupon.title || selectedCoupon.description || 'Cupom ativo'}
               </h4>
            </div>

            <div className="bg-slate-50 p-10 space-y-6">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Benefício de Membro</div>
              <div className="text-5xl font-black text-black tracking-tighter">{formatBenefit(selectedCoupon.discount_value)}</div>
              {currentHasCode && (
                <div className="mt-8 p-6 bg-white border border-black/10 text-2xl font-black text-black tracking-[0.4em] uppercase">
                  {selectedCoupon.code}
                </div>
              )}
            </div>

            <button
              onClick={copyAndOpen}
              className={`w-full h-16 text-[10px] font-bold uppercase tracking-[0.2em] transition-all ${
                copied ? 'bg-amber-800 text-white' : 'bg-black text-white hover:bg-amber-800'
              }`}
            >
              {currentHasCode ? (copied ? 'Copiado' : 'Copiar e Abrir Loja') : 'Ativar Oferta'}
            </button>
          </motion.div>
        </div>
      )}
    </>
  );
});

function formatBenefit(rawValue: string | undefined) {
  const clean = String(rawValue || '').trim();
  if (!clean) return 'ELITE';
  return clean.toUpperCase();
}
