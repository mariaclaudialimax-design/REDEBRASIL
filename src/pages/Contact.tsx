import { Helmet } from 'react-helmet-async';
import { useState } from 'react';
import { Loader2, Mail, MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { SITE_INFO } from '@/src/lib/site';

type FormState = {
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  website: string;
  budget: string;
  message: string;
  hp: string;
};

const initialForm: FormState = {
  company_name: '',
  contact_name: '',
  email: '',
  phone: '',
  website: '',
  budget: '',
  message: '',
  hp: '',
};

export function Contact() {
  const [form, setForm] = useState<FormState>(initialForm);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSent(false);
    setSending(true);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível enviar o formulário.');

      setSent(true);
      setForm(initialForm);
    } catch (err: any) {
      setError(err.message || 'Erro ao enviar.');
    } finally {
      setSending(false);
    }
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="mx-auto max-w-[1080px] px-4 sm:px-6 py-4 md:py-6 space-y-4">
      <Helmet>
        <title>Contato Comercial | {SITE_INFO.brandName}</title>
        <meta
          name="description"
          content="Entre em contato com a equipe comercial da Rede Brasil Ofertas para parcerias com marcas, campanhas e divulgação."
        />
        <link rel="canonical" href={`${window.location.origin}/contato`} />
        <meta property="og:title" content={`Contato Comercial | ${SITE_INFO.brandName}`} />
        <meta property="og:description" content="Fale com nosso time para parcerias e campanhas comerciais." />
        <meta property="og:url" content={`${window.location.origin}/contato`} />
        <meta property="og:type" content="website" />
      </Helmet>

      <section className="ui-card p-4 md:p-5 space-y-3">
        <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
          <ShieldCheck size={12} />
          Contato comercial
        </div>
        <h1 className="text-2xl md:text-[2.4rem] leading-tight font-semibold tracking-tight text-slate-950">
          Formulário para marcas e parceiros
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Quer anunciar produtos, cupons ou fechar parceria com a nossa base? Envie os dados abaixo que nosso time
          responde em até 1 dia útil.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-4">
        <section className="ui-card p-4 md:p-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field
                label="Empresa"
                value={form.company_name}
                onChange={(v) => updateField('company_name', v)}
                required
                placeholder="Nome da marca"
              />
              <Field
                label="Responsável"
                value={form.contact_name}
                onChange={(v) => updateField('contact_name', v)}
                required
                placeholder="Seu nome"
              />
              <Field
                label="E-mail"
                type="email"
                value={form.email}
                onChange={(v) => updateField('email', v)}
                required
                placeholder="voce@empresa.com"
              />
              <Field
                label="WhatsApp"
                value={form.phone}
                onChange={(v) => updateField('phone', v)}
                required
                placeholder="(11) 99999-9999"
              />
              <Field
                label="Site da marca"
                type="url"
                value={form.website}
                onChange={(v) => updateField('website', v)}
                placeholder="https://"
              />
              <SelectField
                label="Faixa de investimento"
                value={form.budget}
                onChange={(v) => updateField('budget', v)}
                options={[
                  { value: '', label: 'Selecione' },
                  { value: 'ate-1000', label: 'Até R$ 1.000' },
                  { value: '1000-5000', label: 'R$ 1.000 a R$ 5.000' },
                  { value: '5000-20000', label: 'R$ 5.000 a R$ 20.000' },
                  { value: 'acima-20000', label: 'Acima de R$ 20.000' },
                ]}
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Objetivo da parceria
              </label>
              <textarea
                rows={5}
                required
                value={form.message}
                onChange={(e) => updateField('message', e.target.value)}
                placeholder="Conte o objetivo, tipo de produto/cupom e período da campanha..."
                className="w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 py-2 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
              />
            </div>

            <input
              type="text"
              value={form.hp}
              onChange={(e) => updateField('hp', e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
            />

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                {error}
              </div>
            )}
            {sent && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                Mensagem enviada com sucesso. Vamos retornar no seu e-mail.
              </div>
            )}

            <button type="submit" disabled={sending} className="ui-btn-primary w-full px-4 py-3 text-sm hover:bg-slate-800">
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {sending ? 'Enviando...' : 'Enviar proposta'}
            </button>
          </form>
        </section>

        <aside className="space-y-3">
          <div className="ui-card p-4">
            <h3 className="text-sm font-semibold text-slate-900">Canal direto</h3>
            <div className="mt-3 space-y-2 text-sm">
              <a
                href={`mailto:${SITE_INFO.supportEmail || 'contato@redebrasilofertas.com.br'}`}
                className="ui-card-muted p-3 flex items-center gap-2 hover:bg-[#eef3ff]"
              >
                <Mail size={14} className="text-blue-600" />
                <span className="text-slate-700">{SITE_INFO.supportEmail || 'contato@redebrasilofertas.com.br'}</span>
              </a>
              <a
                href={SITE_INFO.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="ui-card-muted p-3 flex items-center gap-2 hover:bg-[#eefbf2]"
              >
                <MessageCircle size={14} className="text-emerald-600" />
                <span className="text-slate-700">WhatsApp comercial</span>
              </a>
            </div>
          </div>

          <div className="ui-card-muted p-4">
            <h4 className="text-sm font-semibold text-slate-900">Tipos de parceria</h4>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              <li>Publicação de ofertas patrocinadas</li>
              <li>Divulgação de cupons exclusivos</li>
              <li>Campanhas sazonais por categoria</li>
              <li>Ativação via canais sociais</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
