import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Copy, ShieldCheck, ArrowRight, Ticket, Loader2 } from 'lucide-react';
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
        let res = await fetch(`/api/products?id=${normalizedId}&single=true`);
        let json = await res.json();
        let data = json.data || json;

        if (res.ok && data && data.id) {
          setEntity(data);
          setType('product');
          setCountdown(data.coupon_code ? 3 : 2);
          setRedirectUrl(`/api/redirect?id=${data.id}`);
          return;
        }

        res = await fetch(`/api/public-coupons?id=${normalizedId}`);
        json = await res.json();
        const coupon = json.coupon || (Array.isArray(json.coupons) ? json.coupons[0] : null);

        if (coupon) {
          setEntity(coupon);
          setType('coupon');
          setCountdown(coupon.code ? 3 : 2);
          setRedirectUrl(`/api/redirect?coupon_id=${coupon.id}`);
          return;
        }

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
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="mx-auto w-16 h-16 bg-slate-50 rounded-xl flex items-center justify-center text-slate-300">
            <Ticket size={32} />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-slate-900">Link não encontrado</h1>
            <p className="text-slate-500">Essa oferta pode ter expirado. Redirecionando para a página inicial...</p>
          </div>
        </div>
      </div>
    );
  }

  const code = type === 'product' ? entity?.coupon_code : entity?.code;
  const storeName = type === 'product' ? entity?.platform : (entity?.store || entity?.platform);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="w-full max-w-lg space-y-8">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white border border-slate-200 rounded-xl shadow-xl shadow-slate-200/50 p-8 md:p-12 relative overflow-hidden"
        >
          {/* Top Progress Bar */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-slate-100">
            <motion.div
                initial={{ width: 0 }}
                animate={{ width: '100%' }}
                transition={{ duration: code ? 3 : 2, ease: 'linear' }}
                className="h-full bg-slate-900"
            />
          </div>

          <div className="flex flex-col items-center text-center space-y-8">
             {/* Icon/Image Slot */}
             <div className="w-24 h-24 rounded-lg bg-white border border-slate-100 p-4 flex items-center justify-center shadow-sm">
                {type === 'product' ? (
                    <img src={entity?.image_url} alt="" className="w-full h-full object-contain" />
                ) : (
                    <Ticket size={40} className="text-slate-400" />
                )}
             </div>

             <div className="space-y-3">
               <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-50 text-slate-600 text-[10px] font-bold uppercase tracking-widest rounded border border-slate-100">
                  <ShieldCheck size={14} /> Link Verificado
               </div>
               <h1 className="text-2xl font-bold text-slate-900">
                  Encaminhando para {storeName || 'Loja'}
               </h1>
               <p className="text-slate-500 text-sm font-medium">
                  Você será redirecionado em <span className="text-slate-900 font-bold">{countdown}s</span>
               </p>
             </div>

             <AnimatePresence>
                {code && (
                    <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="w-full p-6 bg-slate-50 rounded-lg border border-slate-200 space-y-4"
                    >
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">CÓDIGO DO CUPOM</span>
                          <div className="text-3xl font-black text-slate-900 uppercase tracking-tight">{code}</div>
                        </div>
                        <button 
                            onClick={copyCode}
                            className={`w-full h-12 rounded-md font-bold text-sm transition-all ${
                                copied ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                        >
                            {copied ? 'CÓDIGO COPIADO!' : 'COPIAR CÓDIGO'}
                        </button>
                    </motion.div>
                )}
             </AnimatePresence>

             <div className="flex flex-col items-center gap-4">
               <button
                  onClick={() => runRedirect()}
                  disabled={isRedirecting}
                  className="flex items-center gap-2 text-slate-400 font-bold text-xs hover:text-slate-900 transition-colors uppercase tracking-widest"
               >
                  {isRedirecting ? (
                    <>Redirecionando <Loader2 size={14} className="animate-spin" /></>
                  ) : (
                    <>Ir agora sem esperar <ArrowRight size={14} /></>
                  )}
               </button>
             </div>
          </div>
        </motion.div>

        <div className="flex items-center justify-center gap-4 text-[10px] font-bold text-slate-300 uppercase tracking-[0.2em]">
            <span>Rede Brasil</span>
            <div className="w-1 h-1 rounded-full bg-slate-200" />
            <span>Sistema Seguro</span>
        </div>
      </div>
    </div>
  );
}
