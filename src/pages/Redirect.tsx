import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Check, Copy, ExternalLink, ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function Redirect() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<any>(null);
  const [countdown, setCountdown] = useState(2);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState<string>('');

  useEffect(() => {
    async function loadProduct() {
      if (!id) return;

      const normalizedId = String(id).trim().toLowerCase();

      const { data, error } = await supabase
        .from('products')
        .select('id,affiliate_url,product_link,name,price,coupon_code,platform')
        .eq('id', normalizedId)
        .single();

      let resolvedProduct = data;

      if ((error || !data) && normalizedId.length >= 6 && normalizedId.length < 36) {
        const { data: recentProducts } = await supabase
          .from('products')
          .select('id,affiliate_url,product_link,name,price,coupon_code,platform')
          .order('created_at', { ascending: false })
          .limit(800);

        if (Array.isArray(recentProducts)) {
          resolvedProduct =
            recentProducts.find((item) =>
              String(item.id || '')
                .toLowerCase()
                .startsWith(normalizedId)
            ) || null;
        }
      }

      if (!resolvedProduct) {
        setError(true);
        setTimeout(() => navigate('/'), 2500);
        return;
      }

      setProduct(resolvedProduct);
      setCountdown(resolvedProduct.coupon_code ? 5 : 2);
      setRedirectUrl(`/api/redirect?id=${resolvedProduct.id}`);
    }

    loadProduct();
  }, [id, navigate]);

  useEffect(() => {
    if (!product || countdown < 0) return;

    if (countdown === 0) {
      if (redirectUrl) {
        window.location.href = redirectUrl;
      } else if (product.affiliate_url) {
        window.location.href = product.affiliate_url;
      }
      return;
    }

    const timer = setInterval(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown, product]);

  function copyCoupon() {
    if (!product?.coupon_code) return;
    navigator.clipboard.writeText(product.coupon_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#f7f7f7] flex items-center justify-center px-4">
        <div className="ui-card max-w-md w-full p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-md border border-[#e7e7e7] bg-white">
            <ShoppingBag size={22} className="text-slate-500" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">Oferta não encontrada</h1>
          <p className="mt-2 text-slate-500">Redirecionando para a página inicial...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f7f7] flex items-center justify-center px-4 py-10">
      <div className="ui-card max-w-md w-full p-6 md:p-8 text-center space-y-6">
        <div className="h-1.5 w-full rounded-md bg-[#efefef] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: '100%' }}
            transition={{ duration: product?.coupon_code ? 5 : 2, ease: 'linear' }}
            className="h-full bg-blue-600"
          />
        </div>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-md border border-[#e7e7e7] bg-[#f3f3f3]">
          <ShoppingBag size={22} className="text-slate-700" />
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Aguarde</p>
          <h2 className="mt-1 text-xl font-semibold text-slate-900">
            Redirecionando em <span className="text-blue-700">{countdown}</span>...
          </h2>
        </div>

        <AnimatePresence>
          {product?.coupon_code && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-600">Cupom disponível</p>
              <button
                onClick={copyCoupon}
                className="w-full ui-card-muted p-4 text-left transition-colors hover:bg-[#eef9f1]"
              >
                <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-semibold">Código</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{product.coupon_code}</div>
              </button>
              <button
                onClick={copyCoupon}
                className="ui-btn-secondary px-4 py-2 text-xs hover:bg-[#f5f5f5]"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copiado' : 'Copiar cupom'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="border-t border-[#efefef] pt-4 text-sm text-slate-500">
          Não foi redirecionado?{' '}
          <a
            href={redirectUrl || product?.affiliate_url}
            className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline"
          >
            Clique aqui <ExternalLink size={12} />
          </a>
        </div>
      </div>
    </div>
  );
}
