import React, { useState } from 'react';
import { Copy, ExternalLink, CheckCircle2, Ticket } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CouponCardProps {
  coupon: {
    id: string;
    code: string;
    description: string;
    store: string;
    affiliate_url: string;
    discount_value?: string;
  };
}

export const CouponCard: React.FC<CouponCardProps> = ({ coupon }) => {
  const [copied, setCopied] = useState(false);

  const handleCopyAndGo = () => {
    navigator.clipboard.writeText(coupon.code);
    setCopied(true);
    
    // Open store in new tab after a short delay
    setTimeout(() => {
      window.open(coupon.affiliate_url, '_blank');
      setCopied(false);
    }, 1500);
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 hover:shadow-xl hover:shadow-primary/10 transition-all flex flex-col md:flex-row items-center gap-6 group"
    >
      {/* Store Logo/Icon */}
      <div className="w-20 h-20 bg-gray-50 rounded-2xl flex items-center justify-center shrink-0 border border-gray-100 group-hover:border-primary/30 transition-colors">
        <div className="text-primary-dark opacity-40 group-hover:opacity-100 transition-opacity">
          <Ticket size={32} />
        </div>
      </div>

      {/* Content */}
      <div className="flex-grow text-center md:text-left">
        <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
          <span className="text-[10px] font-black uppercase tracking-widest text-primary-dark bg-primary/10 px-2 py-0.5 rounded-full">
            {coupon.store}
          </span>
          {coupon.discount_value && (
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              {coupon.discount_value} OFF
            </span>
          )}
        </div>
        <h3 className="text-lg font-bold text-gray-900 mb-2 line-clamp-1">{coupon.description}</h3>
        <p className="text-xs text-gray-400 font-medium">Válido para produtos selecionados</p>
      </div>

      {/* Action */}
      <div className="shrink-0 w-full md:w-auto">
        <button
          onClick={handleCopyAndGo}
          className={`w-full md:w-48 py-4 px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-3 transition-all relative overflow-hidden ${
            copied 
              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-100' 
              : 'bg-gray-900 text-white hover:bg-gray-800 shadow-lg shadow-gray-200'
          }`}
        >
          <AnimatePresence mode="wait">
            {copied ? (
              <motion.span
                key="copied"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                className="flex items-center gap-2"
              >
                Copiado! <CheckCircle2 size={18} />
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                className="flex items-center gap-2"
              >
                {coupon.code} <Copy size={18} />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
        <p className="text-[10px] text-center text-gray-400 mt-2 font-bold uppercase tracking-tighter">
          Clique para copiar e ir à loja
        </p>
      </div>
    </motion.div>
  );
}
