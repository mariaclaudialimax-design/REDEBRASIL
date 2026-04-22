import React, { useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Ticket, X } from 'lucide-react';
import { motion } from 'motion/react';

interface CouponCardProps {
  coupon: {
    id: string;
    slug?: string;
    code: string;
    title?: string;
    description?: string;
    store?: string;
    platform?: string;
    affiliate_url: string;
    discount_value?: string;
    expiry_date?: string;
    created_at?: string;
  };
}

export const CouponCard: React.FC<CouponCardProps> = ({ coupon }) => {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const storeName = coupon.store || coupon.platform || 'Loja';
  const title = String(coupon.title || coupon.description || 'Desconto exclusivo').trim();
  const code = String(coupon.code || '').trim();
  const hasCode = isCodeCoupon(code);
  const benefit = formatBenefit(coupon.discount_value || '', hasCode);

  const openStore = () => {
    window.open(`/r/${coupon.id}`, '_blank', 'noopener,noreferrer');
  };

  const copyAndOpen = async () => {
    if (hasCode) {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
    openStore();
  };

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        className="ui-card group bg-white border border-slate-100 rounded-lg hover:border-slate-300 transition-all p-5"
      >
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* BENEFIT AREA */}
          <div className="shrink-0 w-24 h-24 bg-slate-50 rounded-lg flex flex-col items-center justify-center border border-slate-100">
            <span className="text-xl font-black text-slate-900 tracking-tight">{benefit}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">DESCONTO</span>
          </div>

          {/* CONTENT AREA */}
          <div className="flex-1 min-w-0 text-center md:text-left space-y-2">
            <div className="flex items-center justify-center md:justify-start gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{storeName}</span>
              <div className="w-1 h-1 bg-slate-200 rounded-full" />
              <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1">
                 <CheckCircle2 size={12} /> Cupom Ativo
              </div>
            </div>
            <h3 className="text-lg font-bold text-slate-900 group-hover:text-slate-700 transition-colors">
              {title}
            </h3>
          </div>

          {/* ACTION */}
          <div className="shrink-0 w-full md:w-auto">
             <button
              type="button"
              onClick={() => setOpen(true)}
              className="w-full md:px-8 h-12 bg-slate-900 text-white rounded-md text-sm font-bold hover:bg-slate-800 transition-all shadow-lg shadow-slate-900/10"
            >
              {hasCode ? 'Pegar Cupom' : 'Ativar Oferta'}
            </button>
          </div>
        </div>
      </motion.article>

      {open && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden relative"
          >
            <button onClick={() => setOpen(false)} className="absolute right-5 top-5 text-slate-300 hover:text-slate-900 transition-colors">
              <X size={20} />
            </button>

            <div className="p-10 text-center space-y-8">
              <div className="space-y-3">
                <div className="w-16 h-16 bg-slate-50 rounded-xl mx-auto flex items-center justify-center text-slate-400 border border-slate-100">
                  <Ticket size={32} />
                </div>
                <h4 className="text-2xl font-bold text-slate-900 leading-tight">{title}</h4>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{storeName}</p>
              </div>

              <div className="bg-slate-50 rounded-lg p-8 space-y-4 border border-slate-200">
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">VALOR DO DESCONTO</div>
                <div className="text-4xl font-black text-slate-900 tracking-tight">{benefit}</div>
                
                {hasCode && (
                  <div className="relative group cursor-pointer mt-6" onClick={copyAndOpen}>
                    <div className="p-5 bg-white border border-slate-200 rounded-md text-2xl font-black text-slate-900 tracking-widest uppercase">
                      {code}
                    </div>
                    <div className="mt-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      {copied ? 'CÓDIGO COPIADO!' : 'Clique para copiar'}
                    </div>
                  </div>
                )}
              </div>

              <button 
                onClick={copyAndOpen} 
                className="w-full h-14 bg-slate-900 text-white rounded-md text-sm font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
              >
                Ir para a Loja <ExternalLink size={18} />
              </button>
              
              <p className="text-[10px] text-slate-400 font-medium">
                O desconto será aplicado ao inserir o código no carrinho da {storeName}.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </>
  );
};

function isCodeCoupon(code: string) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

function formatBenefit(rawBenefit: string, hasCopyableCode: boolean) {
  const clean = String(rawBenefit || '').replace(/\s+/g, ' ').trim();
  const percentMatch = clean.match(/(\d{1,3})\s*%/);
  if (percentMatch) return `${percentMatch[1]}% OFF`;
  const currencyMatch = clean.match(/R\$\s*([\d.,]+)/i);
  if (currencyMatch) return `R$ ${currencyMatch[1]}`;
  return hasCopyableCode ? 'CUPOM' : 'OFERTA';
}
