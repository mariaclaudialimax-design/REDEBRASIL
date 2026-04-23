import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, ShoppingBag, Ticket, Loader2, CheckCircle2, Copy, AlertCircle } from 'lucide-react';

export default function Redirect() {
  const [searchParams] = useSearchParams();
  const [countdown, setCountdown] = useState(3);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entity, setEntity] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const productId = searchParams.get('product_id');
  const couponId = searchParams.get('coupon_id');
  const type = productId ? 'product' : 'coupon';
  const id = productId || couponId;

  useEffect(() => {
    async function fetchData() {
      if (!id) {
        setError('ID não fornecido');
        setLoading(false);
        return;
      }

      try {
        const endpoint = type === 'product' ? `/api/products/${id}` : `/api/coupons/${id}`;
        const res = await fetch(endpoint);
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Erro ao carregar dados');
        setEntity(type === 'product' ? data.product : data.coupon);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [id, type]);

  useEffect(() => {
    if (loading || error || !entity) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleRedirect();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, error, entity]);

  const handleRedirect = () => {
    const url = type === 'product' ? entity.affiliate_url : entity.affiliate_url;
    if (url) {
      window.location.href = url;
    }
  };

  const handleCopy = async () => {
    const code = type === 'product' ? entity?.coupon_code : entity?.code;
    if (code) {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={48} />
      </div>
    );
  }

  if (error || !entity) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 text-center space-y-4 max-w-md">
          <AlertCircle className="mx-auto text-red-500" size={48} />
          <h1 className="text-xl font-bold text-gray-900">Ops! Algo deu errado</h1>
          <p className="text-gray-500">{error || 'Não conseguimos encontrar o que você procurava.'}</p>
          <a href="/" className="inline-block bg-blue-600 text-white px-6 py-2 rounded-lg font-bold">Voltar para a Home</a>
        </div>
      </div>
    );
  }

  const code = type === 'product' ? entity?.coupon_code : entity?.code;
  const storeName = type === 'product' ? entity?.platform : (entity?.store || entity?.platform);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-xl shadow-xl border border-gray-100 p-8 md:p-12 text-center space-y-8">
        <div className="space-y-4">
          <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
            {type === 'product' ? <ShoppingBag size={40} /> : <Ticket size={40} />}
          </div>
          <h1 className="text-2xl font-black text-gray-900">Redirecionando você...</h1>
          <p className="text-gray-500">Você será levado para a loja <strong>{storeName}</strong> em {countdown} segundos.</p>
        </div>

        {code && (
          <div className="bg-blue-50 p-6 rounded-xl space-y-4 border border-blue-100">
            <p className="text-sm font-bold text-blue-800 uppercase tracking-wider">Use este cupom no carrinho:</p>
            <div className="flex items-center justify-center gap-4">
              <span className="text-3xl font-black text-gray-900 tracking-widest">{code}</span>
              <button 
                onClick={handleCopy}
                className={`p-2 rounded-lg transition-all ${copied ? 'bg-green-500 text-white' : 'bg-white text-blue-600 shadow-sm border border-blue-100'}`}
              >
                {copied ? <CheckCircle2 size={24} /> : <Copy size={24} />}
              </button>
            </div>
            {copied && <p className="text-xs font-bold text-green-600 uppercase">Copiado com sucesso!</p>}
          </div>
        )}

        <div className="space-y-4">
          <button 
            onClick={handleRedirect}
            className="w-full h-14 bg-blue-600 text-white rounded-xl font-bold text-lg flex items-center justify-center gap-2 hover:bg-blue-700 shadow-lg shadow-blue-100 transition-all"
          >
            Ir para a Loja <ExternalLink size={20} />
          </button>
          <a href="/" className="block text-sm text-gray-400 hover:text-gray-600 font-medium underline">Cancelar e voltar para a home</a>
        </div>
      </div>
    </div>
  );
}
