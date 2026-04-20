
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Copy, ShoppingBag, ShieldCheck, Zap, ArrowRight, Ticket } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { prepareOutboundRedirect } from '@/src/lib/tracking';

export function Redirect() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [entity, setEntity] = useState<any>(null);
  const [countdown, setCountdown] = useState(2);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState<string>('');
  const [type, setType] = useState<'product' | 'coupon'>('product');
  const [isRedirecting, setIsRedirecting] = useState(false);

  useEffect(() => {
    async function loadEntity() {
      if (!id) return;
      const normalizedId = String(id).trim().toLowerCase().replace(/^s/, '');
      
      try {
        // Try Product
        let res = await fetch(`/api/products?id=${normalizedId}&single=true`);
        let json = await res.json();
        let data = json.data || json;

        if (res.ok && data && data.id) {
          setEntity(data);
          setType('product');
          setCountdown(data.coupon_code ? 4 : 2);
          setRedirectUrl(`/api/redirect?id=${data.id}`);
          return;
        }

        // Try Coupon
        res = await fetch(`/api/public-coupons?id=${normalizedId}`);
        json = await res.json();
        const coupon = json.coupon || (Array.isArray(json.coupons) ? json.coupons[0] : null);

        if (coupon) {
          setEntity(coupon);
          setType('coupon');
          setCountdown(coupon.code ? 4 : 2);
          setRedirectUrl(`/api/redirect?coupon_id=${coupon.id}`);
          return;
        }

        // Final fail
        setError(true);
        setTimeout(() => navigate('/'), 2500);

      } catch (err) {
        console.error(err);
        setError(true);
        setTimeout(() => navigate('/'), 2500);
      }
    }

    loadEntity();
  }, [id, navigate]);

  const runRedirect = useCallback(async () => {
    if (!entity || isRedirecting) return;
    setIsRedirecting(true);

    const fallbackUrl = redirectUrl || entity.affiliate_url;
    if (!fallbackUrl) {
      setIsRedirecting(false);
      return;
    }

    try {
      const prepared = await prepareOutboundRedirect({
        redirectUrl: fallbackUrl,
        productId: type === 'product' ? entity?.id : null,
        value: type === 'product' ? Number(entity?.price || 0) : 0,
        platform: type === 'product' ? entity?.platform : (entity?.store || entity?.platform),
        pageType: 'redirect',
      });
      window.location.href = prepared.redirectUrl || fallbackUrl;
    } catch (_error) {
      setIsRedirecting(false);
      window.location.href = fallbackUrl;
    }
  }, [entity, isRedirecting, redirectUrl, type]);

  useEffect(() => {
    if (!entity || countdown < 0 || isRedirecting) return;
    if (countdown === 0) {
      void runRedirect();
      return;
    }
    const timer = setInterval(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown, entity, isRedirecting, runRedirect]);

  function copyCode() {
    const code = type === 'product' ? entity?.coupon_code : entity?.code;
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-[32px] border border-slate-100 max-w-md w-full p-10 text-center shadow-xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 text-slate-400">
            <ShoppingBag size={32} />
          </div>
          <h1 className="mt-6 text-2xl font-black text-slate-900">Oferta Expirada</h1>
          <p className="mt-3 text-slate-500 font-medium">Não conseguimos encontrar essa oferta. Redirecionando para a home...</p>
        </div>
      </div>
    );
  }

  const code = type === 'product' ? entity?.coupon_code : entity?.code;
  const storeName = type === 'product' ? entity?.platform : (entity?.store || entity?.platform);

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] flex items-start md:items-center justify-center pt-12 md:pt-0 pb-32 px-4 overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -right-[10%] w-[40%] h-[40%] bg-blue-100/40 blur-[120px] rounded-full" />
        <div className="absolute -bottom-[10%] -left-[10%] w-[40%] h-[40%] bg-emerald-100/40 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10 w-full max-w-xl">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/80 backdrop-blur-2xl rounded-[40px] border border-white shadow-[0_32px_80px_rgba(15,23,42,0.08)] p-6 md:p-12 text-center"
        >
          <div className="absolute top-0 left-0 w-full h-1.5 px-12 pt-6 md:pt-10">
            <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: code ? 4 : 2, ease: 'linear' }}
                    className="h-full bg-blue-600 rounded-full"
                />
            </div>
          </div>

          <div className="mt-4 flex flex-col items-center">
             <div className="relative mb-8">
                <div className="w-24 h-24 rounded-3xl bg-white border border-slate-100 shadow-sm p-4 overflow-hidden flex items-center justify-center">
                    {type === 'product' ? (
                        <img src={entity?.image_url} alt="" className="w-full h-full object-contain" />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-blue-600">
                            <Ticket size={40} />
                        </div>
                    )}
                </div>
                <div className="absolute -bottom-2 -right-2 bg-blue-600 text-white p-2 rounded-xl shadow-lg">
                    <Zap size={16} fill="currentColor" />
                </div>
             </div>

             <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-[#059669] text-[10px] font-extrabold uppercase tracking-widest mb-4">
                <ShieldCheck size={14} /> Link Seguro Verificado
             </div>

             <h2 className="text-2xl md:text-3xl font-black text-slate-900 leading-tight mb-2">
                Preparando sua {type === 'product' ? 'oferta' : 'cupom'}...
             </h2>
             <p className="text-slate-500 font-medium mb-8 max-w-[32ch] mx-auto">
                Você será enviado para a <span className="font-bold text-slate-800 capitalize">{storeName}</span> em <span className="text-blue-600 font-black">{countdown}s</span>
             </p>

             <AnimatePresence>
                {code && (
                    <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="w-full mb-8"
                    >
                        <div className="bg-slate-50 rounded-[32px] p-6 border border-slate-100 relative group overflow-hidden">
                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] mb-2">Use este cupom no checkout</p>
                            <div className="text-3xl md:text-4xl font-black text-slate-900 mb-4 tracking-tight">{code}</div>
                            <button 
                                onClick={copyCode}
                                className={`w-full h-12 rounded-2xl flex items-center justify-center gap-2 font-black transition-all ${
                                    copied ? 'bg-emerald-600 text-white shadow-emerald-200' : 'bg-blue-600 text-white shadow-blue-200'
                                } shadow-lg hover:scale-[1.02] active:scale-[0.98]`}
                            >
                                {copied ? <Check size={18} /> : <Copy size={18} />}
                                {copied ? 'CUPOM COPIADO!' : 'COPIAR CUPOM'}
                            </button>
                        </div>
                    </motion.div>
                )}
             </AnimatePresence>

             <a
                href={redirectUrl}
                onClick={(event) => {
                  event.preventDefault();
                  void runRedirect();
                }}
                className="group flex items-center gap-2 text-slate-400 font-bold text-sm hover:text-blue-600 transition-colors"
             >
                {isRedirecting ? 'Redirecionando...' : 'Ir agora sem esperar'} <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
             </a>
          </div>
        </motion.div>

        <div className="mt-8 flex items-center justify-center gap-6 opacity-30 grayscale contrast-125">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-900">RedeBrasil Ofertas</span>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-900 underline">Segurança Total</span>
        </div>
      </div>
    </div>
  );
}
