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

  const storeName = coupon.store || coupon.platform || 'Loja parceira';
  const title = String(coupon.title || coupon.description || 'Oferta com beneficio').trim();
  const code = String(coupon.code || '').trim();
  const hasCode = isCodeCoupon(code);
  const benefit = formatBenefit(coupon.discount_value || '', hasCode);
  const detailsUrl = `/cupons/${encodeURIComponent(String(coupon.slug || coupon.id || '').trim())}`;

  const openStore = () => {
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

  return (
    <>
      <motion.article
        whileTap={{ scale: 0.97 }}
        className="group overflow-hidden border border-slate-200 bg-white shadow-[0_8px_22px_rgba(8,36,60,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(8,36,60,0.1)]"
      >
        <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:gap-5">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
              {storeName}
            </div>
            <h3 className="mt-1 line-clamp-2 text-[16px] font-semibold leading-[1.25] text-slate-900 md:text-[18px]">
              {title}
            </h3>
            <a
              href={detailsUrl}
              className="mt-2 inline-flex text-[12px] font-semibold text-[#0a2942] underline-offset-2 hover:underline"
            >
              Ver detalhes do cupom
            </a>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="w-full md:w-auto md:min-w-[176px]"
          >
            <span className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#00bf63] px-4 text-[15px] font-extrabold text-white transition-colors hover:bg-[#00a857]">
              {hasCode ? 'Ver cupom' : 'Ativar oferta'}
            </span>
          </button>
        </div>
      </motion.article>

      {open && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/45 p-3 md:items-center">
          <button className="absolute inset-0" aria-label="Fechar" onClick={() => setOpen(false)} />

          <div className="relative w-full max-w-md border border-slate-200 bg-white p-4 shadow-2xl">
            <button
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center border border-slate-200 text-slate-500"
              aria-label="Fechar popup"
            >
              <X size={16} />
            </button>

            <div className="pr-8">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{storeName}</div>
              <h4 className="mt-1 text-lg font-semibold leading-tight text-slate-900">{title}</h4>
            </div>

            <div className="mt-4 border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Beneficio</div>
              <div className="mt-1 inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                <Ticket size={14} />
                {benefit}
              </div>
              {hasCode && (
                <div className="mt-2 border border-[#cfe4ff] bg-[#edf5ff] px-3 py-2 font-mono text-base font-bold text-[#0a2942]">
                  {code}
                </div>
              )}
            </div>

            <button
              onClick={copyAndOpen}
              className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white ${
                copied ? 'bg-emerald-600' : 'bg-[#00bf63] hover:bg-[#00a857]'
              }`}
            >
              {hasCode ? (copied ? 'Copiado, abrindo loja' : 'Copiar e ir para loja') : 'Ir para oferta'}
              {hasCode ? copied ? <CheckCircle2 size={16} /> : <Copy size={16} /> : <ExternalLink size={16} />}
            </button>

            {hasCode && (
              <button
                onClick={openStore}
                className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Abrir loja sem copiar
                <ExternalLink size={15} />
              </button>
            )}
          </div>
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
