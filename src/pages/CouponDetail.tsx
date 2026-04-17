import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, Ticket } from 'lucide-react';

import { trackEvent } from '@/src/lib/tracking';

type CouponRow = {
  id: string;
  slug?: string;
  title?: string;
  description?: string;
  code?: string;
  discount_value?: string;
  store?: string;
  platform?: string;
  affiliate_url?: string;
  source_network?: string;
  seo_title?: string;
  seo_description?: string;
  expiry_date?: string;
  created_at?: string;
  updated_at?: string;
};

function isCodeCoupon(code: string) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

function normalizeStore(value: string | null | undefined) {
  const normalized = String(value || '').trim().toLowerCase();
  const known: Record<string, string> = {
    shopee: 'Shopee',
    amazon: 'Amazon',
    magalu: 'Magalu',
    awin: 'AWIN',
    'mercado livre': 'Mercado Livre',
    mercadolivre: 'Mercado Livre',
  };
  return known[normalized] || String(value || '').trim() || 'Loja parceira';
}

function normalizeBenefit(value: string | null | undefined, hasCode: boolean) {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (!clean) return hasCode ? 'Cupom ativo' : 'Oferta ativa';
  return clean;
}

export function CouponDetail() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [coupon, setCoupon] = useState<CouponRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchCoupon() {
      if (!slug) {
        navigate('/cupons', { replace: true });
        return;
      }

      setLoading(true);
      try {
        const response = await fetch(`/api/public-coupons?single=1&type=all&slug=${encodeURIComponent(slug)}`);
        const payload = await response.json().catch(() => ({}));
        let data = payload?.coupon || null;

        if (!response.ok || !data) {
          const byIdResponse = await fetch(`/api/public-coupons?single=1&type=all&id=${encodeURIComponent(slug)}`);
          const byIdPayload = await byIdResponse.json().catch(() => ({}));
          data = byIdPayload?.coupon || null;
          if (!byIdResponse.ok || !data) {
            if (active) setCoupon(null);
            return;
          }
        }

        if (active) {
          setCoupon(data);
          trackEvent('view_coupon', {
            product_id: data.id,
            value: 0,
            data: {
              coupon_id: data.id,
              coupon_slug: data.slug || slug,
              coupon_store: data.store || data.platform || null,
            },
          });
        }
      } catch (_error) {
        if (active) setCoupon(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchCoupon();
    return () => {
      active = false;
    };
  }, [slug, navigate]);

  const hasCode = isCodeCoupon(String(coupon?.code || ''));
  const code = String(coupon?.code || '').trim();
  const store = normalizeStore(coupon?.store || coupon?.platform);
  const benefit = normalizeBenefit(coupon?.discount_value, hasCode);
  const pageSlug = coupon?.slug || slug;
  const canonical =
    typeof window !== 'undefined' ? `${window.location.origin}/cupons/${encodeURIComponent(pageSlug)}` : '';

  const seo = useMemo(() => {
    if (!coupon) return null;
    const fallbackTitle = `${coupon.title || 'Cupom de desconto'} | ${store} | Rede Brasil Ofertas`;
    const fallbackDescription =
      coupon.description ||
      (hasCode
        ? `Use o cupom ${code} na ${store} e economize mais na sua compra.`
        : `Ative a oferta da ${store} pelo nosso link oficial e aproveite o desconto atual.`);

    return {
      title: coupon.seo_title || fallbackTitle,
      description: coupon.seo_description || fallbackDescription,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Offer',
        name: coupon.title || `Cupom ${store}`,
        description: coupon.seo_description || fallbackDescription,
        url: canonical || undefined,
        availability: 'https://schema.org/InStock',
        seller: { '@type': 'Organization', name: store },
        validThrough: coupon.expiry_date || undefined,
      },
    };
  }, [coupon, store, hasCode, code, canonical]);

  const openStore = () => {
    if (!coupon?.id) return;
    window.open(`/r/${coupon.id}`, '_blank', 'noopener,noreferrer');
  };

  const copyAndOpen = async () => {
    if (!hasCode) {
      openStore();
      return;
    }
    await navigator.clipboard.writeText(code);
    setCopied(true);
    openStore();
    window.setTimeout(() => setCopied(false), 1400);
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[40vh] w-full max-w-[980px] items-center justify-center px-4 py-10">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#00bf63]" />
      </div>
    );
  }

  if (!coupon) {
    return (
      <div className="mx-auto w-full max-w-[980px] space-y-4 px-4 py-8">
        <Link to="/cupons" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} />
          Voltar para cupons
        </Link>
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-600">
          Cupom nao encontrado ou expirado.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[980px] space-y-4 px-4 py-6 md:space-y-5">
      {seo && (
        <Helmet>
          <title>{seo.title}</title>
          <meta name="description" content={seo.description} />
          {canonical ? <link rel="canonical" href={canonical} /> : null}
          <script type="application/ld+json">{JSON.stringify(seo.jsonLd)}</script>
        </Helmet>
      )}

      <Link to="/cupons" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft size={16} />
        Voltar para cupons
      </Link>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(8,36,60,0.08)] md:p-6">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{store}</div>
        <h1 className="mt-2 text-2xl font-black leading-tight text-slate-950 md:text-3xl">{coupon.title || 'Cupom ativo'}</h1>
        {coupon.description ? <p className="mt-3 text-sm leading-relaxed text-slate-600">{coupon.description}</p> : null}

        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Beneficio</div>
          <div className="mt-1 inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Ticket size={14} />
            {benefit}
          </div>
          {hasCode ? (
            <div className="mt-3 rounded-xl border border-[#cfe4ff] bg-[#edf5ff] px-3 py-2 font-mono text-lg font-black text-[#0a2942]">
              {code}
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid gap-2 md:grid-cols-2">
          <button
            type="button"
            onClick={copyAndOpen}
            className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white ${
              copied ? 'bg-emerald-600' : 'bg-[#00bf63] hover:bg-[#00a857]'
            }`}
          >
            {hasCode ? (copied ? 'Copiado, abrindo loja' : 'Copiar e ir para loja') : 'Ativar oferta agora'}
            {hasCode ? copied ? <CheckCircle2 size={16} /> : <Copy size={16} /> : <ExternalLink size={16} />}
          </button>

          <button
            type="button"
            onClick={openStore}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Abrir loja
            <ExternalLink size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
