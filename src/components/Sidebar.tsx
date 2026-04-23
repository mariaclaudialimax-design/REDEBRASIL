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
      <aside className="hidden w-full lg:flex lg:flex-col lg:gap-6">
        {/* WHATSAPP CALLOUT - Simple Style */}
        <section className="bg-white p-6 border border-gray-200 rounded-lg shadow-sm">
          <div className="flex items-center gap-2 text-green-600 font-bold text-xs uppercase mb-4">
            <MessageCircle size={16} /> Grupo de Ofertas
          </div>
          <h3 className="text-lg font-bold text-gray-900 leading-tight">Receba promoções no seu WhatsApp.</h3>
          <button
            type="button"
            onClick={() => {
              void openWhatsappGroupDirect();
            }}
            className="mt-6 h-11 w-full bg-green-600 text-white text-sm font-bold rounded-md hover:bg-green-700 transition-all"
          >
            Entrar no Grupo
          </button>
        </section>

        {/* FEATURED COUPONS */}
        <section className="bg-white p-6 border border-gray-200 rounded-lg shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 uppercase">Cupons em Destaque</h3>
            <Link to="/cupons" className="text-xs text-blue-600 hover:underline">Ver Todos</Link>
          </div>

          <div className="space-y-4">
            {hasCoupons ? (
              coupons.map((coupon) => (
                <button
                  key={coupon.id}
                  type="button"
                  onClick={() => setSelectedCoupon(coupon)}
                  className="block w-full text-left p-3 border border-gray-100 rounded-md hover:border-blue-200 hover:bg-blue-50 transition-all"
                >
                  <div className="text-[10px] font-bold text-gray-400 uppercase">{coupon.store || 'LOJA'}</div>
                  <div className="mt-1 text-sm font-bold text-gray-800 line-clamp-1">{coupon.title || 'Cupom Ativo'}</div>
                  <div className="mt-2 text-xs font-bold text-green-600 uppercase">{formatBenefit(coupon.discount_value)}</div>
                </button>
              ))
            ) : null}
          </div>
        </section>

        <div className="space-y-4">
          <BannerRenderer position="sidebar" className="aspect-square rounded-lg border border-gray-100" index={0} />
          <BannerRenderer position="sidebar" className="aspect-video rounded-lg border border-gray-100" index={1} />
        </div>
      </aside>

      {/* POPUP - Simple Style */}
      {selectedCoupon && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-md bg-white p-8 rounded-lg shadow-2xl space-y-6"
          >
            <button onClick={() => setSelectedCoupon(null)} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600">
              <X size={24} />
            </button>

            <div className="text-center space-y-2">
               <div className="text-xs font-bold text-gray-400 uppercase">{selectedCoupon.store || 'LOJA'}</div>
               <h4 className="text-xl font-bold text-gray-900 leading-tight">
                  {selectedCoupon.title || selectedCoupon.description || 'Cupom ativo'}
               </h4>
            </div>

            <div className="bg-gray-50 p-6 rounded-md text-center space-y-4">
              <div className="text-sm font-bold text-gray-500">Valor do Desconto</div>
              <div className="text-4xl font-black text-blue-600 tracking-tight">{formatBenefit(selectedCoupon.discount_value)}</div>
              {currentHasCode && (
                <div className="mt-4 p-4 bg-white border-2 border-dashed border-blue-200 text-2xl font-black text-gray-800 tracking-widest uppercase rounded">
                  {selectedCoupon.code}
                </div>
              )}
            </div>

            <button
              onClick={copyAndOpen}
              className={`w-full h-12 text-sm font-bold uppercase rounded-md transition-all ${
                copied ? 'bg-green-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md'
              }`}
            >
              {currentHasCode ? (copied ? 'Copiado!' : 'Copiar Código') : 'Ativar Oferta'}
            </button>
          </motion.div>
        </div>
      )}
    </>
  );
});

function formatBenefit(rawValue: string | undefined) {
  const clean = String(rawValue || '').trim();
  if (!clean) return 'OFERTA';
  return clean.toUpperCase();
}
