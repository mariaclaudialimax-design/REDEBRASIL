import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { ShoppingBag, Copy, Check, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function Redirect() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<any>(null);
  const [countdown, setCountdown] = useState(2);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadProduct() {
      if (!id) return;
      
      const { data, error } = await supabase
        .from('products')
        .select('id,affiliate_url,product_link,name,price,coupon_code,platform')
        .or(`id.eq.${id},id.ilike.${id}%`)
        .single();
        
      if (error || !data) {
        setError(true);
        setTimeout(() => navigate('/'), 3000);
        return;
      }
      
      setProduct(data);
      // Se tiver cupom, 5 segundos. Se não, 2 segundos.
      setCountdown(data.coupon_code ? 5 : 2);
    }
    
    loadProduct();
  }, [id, navigate]);

  useEffect(() => {
    if (!product || countdown <= 0) {
      if (product?.affiliate_url && countdown === 0) {
        // Enviar evento de clique (opcional, já deve estar no track.js)
        window.location.href = product.affiliate_url;
      }
      return;
    }

    const timer = setInterval(() => {
      setCountdown(prev => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown, product]);

  const copyCoupon = () => {
    if (product?.coupon_code) {
      navigator.clipboard.writeText(product.coupon_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white p-6 text-center">
        <div className="space-y-4">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
             <ShoppingBag size={32} />
          </div>
          <h1 className="text-xl font-bold text-slate-800">Oferta não encontrada</h1>
          <p className="text-slate-500">Redirecionando para a página inicial...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50/30 p-6">
      <div className="w-full max-w-md bg-white rounded-[2.5rem] p-8 md:p-12 shadow-2xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center text-center space-y-8 relative overflow-hidden">
        
        {/* Barra de Progresso Superior */}
        <div className="absolute top-0 left-0 w-full h-1.5 bg-slate-100">
           <motion.div 
             initial={{ width: 0 }}
             animate={{ width: '100%' }}
             transition={{ duration: product?.coupon_code ? 5 : 2, ease: "linear" }}
             className="h-full bg-[#FFC107]"
           />
        </div>

        {/* Logo Rede Brasil */}
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 bg-[#FFC107] rounded-3xl flex items-center justify-center shadow-xl shadow-yellow-500/20">
            <ShoppingBag className="text-white" size={40} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col">
             <span className="text-2xl font-black text-slate-800 tracking-tight uppercase leading-none">Rede Brasil</span>
             <span className="text-xs font-bold text-slate-400 tracking-[0.45em] uppercase mt-1 leading-none">Ofertas</span>
          </div>
        </div>

        {/* Status / Countdown */}
        <div className="space-y-2">
           <p className="text-slate-400 font-bold text-sm uppercase tracking-widest">Aguarde um momento</p>
           <h2 className="text-xl font-black text-slate-800">
             Redirecionando para a loja em <span className="text-[#FFC107] inline-block w-6">{countdown}</span>...
           </h2>
        </div>

        {/* Cupom (Se houver) */}
        <AnimatePresence>
          {product?.coupon_code && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full space-y-3"
            >
               <p className="text-xs font-black text-emerald-600 uppercase tracking-tighter">🔥 Tem cupom disponível!</p>
               <div className="relative group">
                  <div className="w-full p-5 bg-emerald-50/50 border-2 border-dashed border-emerald-200 rounded-2xl flex flex-col gap-2 cursor-pointer hover:bg-emerald-50 transition-colors" onClick={copyCoupon}>
                     <span className="text-slate-400 text-[10px] font-bold uppercase">Código do Cupom</span>
                     <span className="text-2xl font-black text-slate-800 tracking-tight uppercase">{product.coupon_code}</span>
                  </div>
                  <button 
                    onClick={copyCoupon}
                    className={`absolute bottom-3 right-3 p-2 rounded-xl flex items-center gap-2 transition-all ${copied ? 'bg-emerald-500 text-white' : 'bg-white text-emerald-600 border border-emerald-100 shadow-sm'}`}
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    <span className="text-[10px] font-black uppercase">{copied ? 'Copiado!' : 'Copiar'}</span>
                  </button>
               </div>
               <p className="text-[10px] text-slate-400 font-medium">Copie o cupom acima para usar no carrinho.</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fallback Link / Footer */}
        <div className="pt-4 border-t border-slate-50 w-full">
           <p className="text-slate-400 text-xs">
             Não foi redirecionado? {' '}
             <a href={product?.affiliate_url} className="text-[#FFC107] font-bold hover:underline inline-flex items-center gap-1">
               Clique aqui <ExternalLink size={12} />
             </a>
           </p>
        </div>
      </div>
      
      {/* Segurança */}
      <div className="mt-8 flex items-center gap-2 text-slate-300">
         <span className="w-4 h-[1px] bg-slate-200" />
         <span className="text-[10px] font-bold uppercase tracking-widest">Link Seguro Rede Brasil</span>
         <span className="w-4 h-[1px] bg-slate-200" />
      </div>
    </div>
  );
}
