import React, { useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Ticket, X } from 'lucide-react';

interface CouponCardProps {
  coupon: {
    id: string;
    slug?: string;
    code: string;
    title?: string;
    description?: string;
    store?: string;
    platform?: string;
    discount_value?: string;
    affiliate_url?: string;
    expiry_date?: string;
  };
}

export function CouponCard({ coupon }: CouponCardProps) {
  const [copied, setCopied] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      
      // Auto redirect after a short delay
      setTimeout(() => {
         handleGoToStore();
      }, 800);
    } catch (err) {
      console.error('Failed to copy!', err);
    }
  };

  const handleGoToStore = () => {
    const id = coupon.id;
    window.open(`/api/redirect?coupon_id=${id}`, '_blank', 'noopener,noreferrer');
  };

  const discountText = coupon.discount_value || 'OFERTA';
  const isShopNow = coupon.code === 'ATIVAR OFERTA' || !coupon.code;

  return (
    <>
      <article 
        className="ui-card flex items-center gap-4 p-4 md:p-6 bg-white hover:border-blue-300 transition-all cursor-pointer"
        onClick={() => setShowModal(true)}
      >
        <div className="w-16 h-16 md:w-20 md:h-20 bg-blue-50 text-blue-600 flex flex-col items-center justify-center rounded-lg border border-blue-100 shrink-0">
           <span className="text-[10px] font-bold uppercase">Cupom</span>
           <Ticket size={24} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{coupon.store || coupon.platform || 'LOJA'}</div>
          <h3 className="text-sm md:text-base font-bold text-gray-800 line-clamp-1">{coupon.title || coupon.description}</h3>
          <div className="flex items-center gap-2 mt-1">
             <span className="text-xs font-bold text-green-600 uppercase">{discountText}</span>
             {coupon.expiry_date && (
                <span className="text-[10px] text-gray-400 font-medium">Expira em: {new Date(coupon.expiry_date).toLocaleDateString()}</span>
             )}
          </div>
        </div>

        <button 
          onClick={(e) => {
            e.stopPropagation();
            setShowModal(true);
          }}
          className="ui-btn-outline px-4 py-2 text-xs"
        >
          {isShopNow ? 'Ver Oferta' : 'Ver Cupom'}
        </button>
      </article>

      {/* Modal - Simple Style */}
      {showModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
          <div className="relative w-full max-w-md bg-white p-8 rounded-lg shadow-2xl space-y-6">
            <button onClick={() => setShowModal(false)} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600">
              <X size={24} />
            </button>

            <div className="text-center space-y-2">
               <div className="text-xs font-bold text-gray-400 uppercase">{coupon.store || 'LOJA'}</div>
               <h4 className="text-xl font-bold text-gray-900 leading-tight">
                  {coupon.title || coupon.description}
               </h4>
            </div>

            <div className="bg-gray-50 p-6 rounded-md text-center space-y-4">
              <div className="text-sm font-bold text-gray-500">Valor do Desconto</div>
              <div className="text-4xl font-black text-blue-600 tracking-tight">{discountText}</div>
              {!isShopNow && (
                <div className="mt-4 p-4 bg-white border-2 border-dashed border-blue-200 text-2xl font-black text-gray-800 tracking-widest uppercase rounded flex items-center justify-between">
                  <span>{coupon.code}</span>
                  <button onClick={handleCopy} className="text-blue-600 hover:text-blue-700">
                    <Copy size={20} />
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={isShopNow ? handleGoToStore : handleCopy}
              className={`w-full h-12 text-sm font-bold uppercase rounded-md transition-all ${
                copied ? 'bg-green-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md'
              }`}
            >
              {isShopNow ? 'Ativar Oferta' : (copied ? 'Copiado!' : 'Copiar e Abrir Loja')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
