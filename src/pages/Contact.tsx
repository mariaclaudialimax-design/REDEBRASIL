import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { Mail, MapPin, ShieldCheck, MessageCircle } from 'lucide-react';
import { SITE_INFO, formatAddress } from '@/src/lib/site';

export function Contact() {
  const address = formatAddress();
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": SITE_INFO.brandName,
    "legalName": SITE_INFO.legalName,
    "url": window.location.origin,
    "email": SITE_INFO.supportEmail || undefined,
    "telephone": SITE_INFO.supportPhone || undefined,
    "address": address
      ? {
          "@type": "PostalAddress",
          "streetAddress": [SITE_INFO.addressLine1, SITE_INFO.addressLine2].filter(Boolean).join(', '),
          "addressLocality": SITE_INFO.addressCityState || undefined,
          "addressCountry": "BR",
        }
      : undefined,
  };

  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4 sm:px-6">
      <Helmet>
        <title>Contato | {SITE_INFO.brandName}</title>
        <meta
          name="description"
          content="Fale com a Rede Brasil Ofertas para suporte, parcerias, dúvidas sobre ofertas e informações institucionais."
        />
        <script type="application/ld+json">{JSON.stringify(organizationSchema)}</script>
      </Helmet>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-5xl mx-auto bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6 sm:p-10"
      >
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary-dark text-[11px] font-black uppercase tracking-[0.3em] mb-4">
            <ShieldCheck size={14} />
            Contato e transparência
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 leading-tight">
            Fale com a Rede Brasil Ofertas
          </h1>
          <p className="mt-4 text-slate-600 leading-relaxed">
            Este é o canal institucional do site para dúvidas, suporte, parcerias e informações
            sobre o funcionamento do portal de curadoria.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mt-10">
          <div className="rounded-3xl border border-gray-100 bg-gray-50 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-primary-dark">
                <Mail size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.35em] text-slate-400">Email</p>
                <p className="text-lg font-black text-slate-900">{SITE_INFO.supportEmail || 'Não informado'}</p>
              </div>
            </div>
            {SITE_INFO.supportEmail ? (
              <a className="text-sm font-bold text-primary-dark hover:underline" href={`mailto:${SITE_INFO.supportEmail}`}>
                Enviar email
              </a>
            ) : null}
          </div>

          <div className="rounded-3xl border border-gray-100 bg-gray-50 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-emerald-500">
                <MessageCircle size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.35em] text-slate-400">WhatsApp</p>
                <p className="text-lg font-black text-slate-900">{SITE_INFO.supportPhone || 'Não informado'}</p>
              </div>
            </div>
            <a className="text-sm font-bold text-emerald-600 hover:underline" href={SITE_INFO.whatsappUrl} target="_blank" rel="noreferrer">
              Abrir canal de contato
            </a>
          </div>

          <div className="rounded-3xl border border-gray-100 bg-gray-50 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-primary-dark">
                <MapPin size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.35em] text-slate-400">Endereço</p>
                <p className="text-lg font-black text-slate-900">{address || 'Não informado'}</p>
              </div>
            </div>
            <p className="text-sm text-slate-500 font-medium">Horário de atendimento: {SITE_INFO.businessHours}</p>
          </div>

          <div className="rounded-3xl border border-gray-100 bg-gray-50 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-slate-700">
                <ShieldCheck size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.35em] text-slate-400">Identificação</p>
                <p className="text-lg font-black text-slate-900">{SITE_INFO.cnpj || 'CNPJ não informado'}</p>
              </div>
            </div>
            <p className="text-sm text-slate-500 font-medium">
              O site atua como portal de curadoria e redireciona para lojas parceiras para a finalização da compra.
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
