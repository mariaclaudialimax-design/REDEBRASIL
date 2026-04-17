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
        className="ui-card group bg-white border border-gray-100 rounded-2xl hover:shadow-xl hover:shadow-gray-200/40 transition-all p-5"
      >
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* BENEFIT AREA */}
          <div className="shrink-0 w-24 h-24 bg-emerald-50 rounded-2xl flex flex-col items-center justify-center border border-emerald-100">
            <span className="text-xl font-black text-emerald-600 tracking-tighter">{benefit}</span>
            <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600/60">Vantagem</span>
          </div>

          {/* CONTENT AREA */}
          <div className="flex-1 min-w-0 text-center md:text-left space-y-1">
            <div className="flex items-center justify-center md:justify-start gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">{storeName}</span>
              <div className="w-1 h-1 bg-gray-200 rounded-full" />
              <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Cupom Ativo</div>
            </div>
            <h3 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-1">
              {title}
            </h3>
          </div>

          {/* ACTION */}
          <div className="shrink-0 w-full md:w-auto">
             <button
              type="button"
              onClick={() => setOpen(true)}
              className="w-full md:px-8 h-12 bg-emerald-500 text-white rounded-full text-sm font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
            >
              {hasCode ? 'Pegar Cupom' : 'Ativar Oferta'}
            </button>
          </div>
        </div>
      </motion.article>

      {open && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/20 backdrop-blur-sm p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-white rounded-[32px] shadow-2xl overflow-hidden relative"
          >
            <button onClick={() => setOpen(false)} className="absolute right-6 top-6 text-gray-300 hover:text-gray-900 transition-colors">
              <X size={24} />
            </button>

            <div className="p-10 text-center space-y-6">
              <div className="space-y-2">
                <div className="w-16 h-16 bg-emerald-50 rounded-2xl mx-auto flex items-center justify-center text-emerald-500">
                  <Ticket size={32} />
                </div>
                <h4 className="text-2xl font-black text-gray-900 leading-tight">{title}</h4>
                <p className="text-sm font-bold text-gray-400 uppercase tracking-widest">{storeName}</p>
              </div>

              <div className="bg-gray-50 rounded-2xl p-8 space-y-4 border border-gray-100">
                <div className="text-[10px] font-black uppercase tracking-widest text-gray-400">Economia Garantida</div>
                <div className="text-4xl font-black text-gray-900 tracking-tighter">{benefit}</div>
                
                {hasCode && (
                  <div className="relative group cursor-pointer mt-6" onClick={copyAndOpen}>
                    <div className="p-5 bg-white border-2 border-dashed border-emerald-200 rounded-xl text-2xl font-black text-emerald-600 tracking-widest font-mono">
                      {code}
                    </div>
                    <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-bold px-4 py-1 rounded-full whitespace-nowrap shadow-xl">
                      {copied ? 'Copiado!' : 'Clique para copiar'}
                    </div>
                  </div>
                )}
              </div>

              <button 
                onClick={copyAndOpen} 
                className="w-full h-14 bg-emerald-500 text-white rounded-full text-sm font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
              >
                Ir para a Loja <ExternalLink size={18} />
              </button>
              
              <p className="text-[10px] text-gray-400 font-medium">
                O desconto será aplicado automaticamente no carrinho ou ao inserir o código acima.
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
