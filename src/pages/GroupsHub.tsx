import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Baby,
  Dumbbell,
  Fish,
  HeartHandshake,
  House,
  MessageCircle,
  Monitor,
  PawPrint,
  Send,
  ShoppingBag,
  Car,
} from 'lucide-react';
import { SITE_INFO } from '@/src/lib/site';
import { getPublicWhatsappGroups, type PublicWhatsappGroup } from '@/src/lib/whatsappGroups';
import { trackWhatsAppClick } from '@/src/lib/tracking';

const CATEGORY_LABELS: Record<string, string> = {
  geral: 'GERAL',
  general: 'GERAL',
  fitness: 'FITNESS',
  'casa-e-decoracao': 'CASA',
  eletronicos: 'ELETRO',
  automotivo: 'AUTO',
  bebes: 'BABY',
  'moda-e-acessorios': 'ELAS',
  'beleza-e-saude': 'BELEZA',
  pet: 'PET',
  pesca: 'PESCA',
  'esportes-e-lazer': 'FITNESS',
};

const CATEGORY_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  geral: ShoppingBag,
  general: ShoppingBag,
  fitness: Dumbbell,
  'casa-e-decoracao': House,
  eletronicos: Monitor,
  automotivo: Car,
  bebes: Baby,
  'moda-e-acessorios': HeartHandshake,
  'beleza-e-saude': HeartHandshake,
  pet: PawPrint,
  pesca: Fish,
};

export function GroupsHub() {
  const [groups, setGroups] = useState<PublicWhatsappGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        setLoading(true);
        const data = await getPublicWhatsappGroups();
        if (!mounted) return;
        setGroups(data);
        setError(null);
      } catch (err: any) {
        if (!mounted) return;
        setError(err?.message || 'Falha ao carregar os grupos.');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void load();
    return () => {
      mounted = false;
    };
  }, []);

  const primaryGroups = useMemo(() => (groups.length ? groups : buildFallbackGroups()), [groups]);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#08243c_0%,#0a2942_100%)] px-4 py-8 text-white md:px-6 md:py-10">
      <Helmet>
        <title>Grupos WhatsApp | Rede Brasil Ofertas</title>
        <meta
          name="description"
          content="Escolha seu nicho e entre no grupo certo da Rede Brasil Ofertas para receber promoções no WhatsApp."
        />
        <link rel="canonical" href={`${window.location.origin}/grupos`} />
      </Helmet>

      <div className="mx-auto max-w-2xl">
        <section className="rounded-[30px] border border-white/10 bg-white/[0.03] p-5 shadow-[0_24px_80px_rgba(4,14,22,0.28)] backdrop-blur md:p-7">
          <div className="flex flex-col items-center">
            <div className="mb-4 overflow-hidden rounded-[24px] border border-white/10 bg-white/10 p-2 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
              <img src="/logo.png" alt="Rede Brasil Ofertas" className="h-24 w-24 rounded-[18px] object-cover" />
            </div>

            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#2fe56d]/25 bg-[#25D366]/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#88f4af]">
              <MessageCircle size={13} />
              WhatsApp
            </div>

            <div className="mb-5 text-center text-[11px] font-semibold uppercase tracking-[0.24em] text-[#8bb2cf]">
              Grupos oficiais
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-2xl border border-red-300/25 bg-red-400/10 px-4 py-3 text-sm text-red-100">
              {error}
            </div>
          )}

          <div className="mb-5 text-center">
            <div className="text-[1.05rem] font-semibold uppercase tracking-[0.06em] text-white md:text-[1.2rem]">
              Escolha abaixo e entre no grupo desejado
            </div>
          </div>

          <div className="space-y-3">
            {loading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-[82px] animate-pulse rounded-[28px] bg-white/10" />
              ))
            ) : (
              primaryGroups.map((group) => {
                const categoryKey = group.category_slug || group.group_type || '';
                const label = CATEGORY_LABELS[categoryKey] || 'GERAL';
                const Icon = CATEGORY_ICONS[categoryKey] || ShoppingBag;

                return (
                  <a
                    key={group.group_jid}
                    href={group.invite_link || '#'}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackWhatsAppClick()}
                    className="group relative flex items-center gap-3 overflow-hidden rounded-[24px] border border-[#00bf63] bg-[#00bf63] px-3.5 py-3 shadow-[0_16px_30px_rgba(4,14,22,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#00b55f] hover:shadow-[0_22px_38px_rgba(4,14,22,0.26)] sm:gap-4 sm:px-4 sm:py-3.5"
                  >
                    <div className="min-w-0 flex flex-1 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/14 sm:h-10 sm:w-10">
                        <Icon size={17} className="text-white sm:h-[18px] sm:w-[18px]" />
                      </div>

                      <div className="min-w-0 truncate text-[0.9rem] font-extrabold uppercase tracking-[0.1em] text-white [text-shadow:0_1px_10px_rgba(5,22,29,0.14)] sm:text-[1rem] sm:tracking-[0.16em] md:text-[1.06rem]">
                        {label}
                      </div>
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/70 bg-[linear-gradient(180deg,#ffffff_0%,#f2f8fb_100%)] px-3.5 py-2.5 text-[0.92rem] font-semibold text-[#15324b] shadow-[0_10px_22px_rgba(10,35,54,0.16)] transition group-hover:translate-x-0.5 group-hover:shadow-[0_14px_26px_rgba(10,35,54,0.22)] sm:gap-2 sm:px-4 sm:text-sm">
                      Entrar
                      <ArrowRight size={15} className="sm:h-4 sm:w-4" />
                    </div>
                  </a>
                );
              })
            )}
          </div>
        </section>

        <section className="mt-4 rounded-[30px] border border-white/10 bg-white/[0.03] p-5 shadow-[0_24px_80px_rgba(4,14,22,0.2)] backdrop-blur md:p-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8bb2cf]">
            <Send size={13} />
            Telegram
          </div>

          <a
            href={SITE_INFO.telegramUrl || '#'}
            target="_blank"
            rel="noreferrer"
            className={`mt-4 group flex items-center justify-between gap-3 rounded-[28px] px-4 py-4 transition sm:gap-4 sm:px-5 sm:py-5 ${
              SITE_INFO.telegramUrl
                ? 'border border-[#5db8ff]/25 bg-[linear-gradient(135deg,#2aabee_0%,#229ed9_100%)] shadow-[0_18px_34px_rgba(11,56,92,0.22)] hover:-translate-y-0.5 hover:shadow-[0_24px_42px_rgba(11,56,92,0.3)]'
                : 'cursor-not-allowed border border-white/10 bg-white/5 opacity-70'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-[0.98rem] font-extrabold uppercase tracking-[0.1em] text-white sm:text-[1.1rem] sm:tracking-[0.16em] md:text-[1.25rem]">
                Telegram
              </div>
              <div className="mt-1 max-w-[15ch] text-[0.9rem] leading-5 text-white/84 sm:max-w-none sm:text-sm">
                Canal único para acompanhar ofertas também por lá.
              </div>
            </div>

            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/60 bg-white px-3.5 py-2.5 text-[0.92rem] font-semibold text-[#15324b] shadow-[0_8px_18px_rgba(10,35,54,0.12)] sm:gap-2 sm:px-5 sm:py-3 sm:text-sm">
              {SITE_INFO.telegramUrl ? 'Entrar' : 'Em breve'}
              <ArrowRight size={15} className="sm:h-4 sm:w-4" />
            </div>
          </a>
        </section>

        <div className="mt-6 text-center text-xs text-white/58">
          <div>Copyright © {new Date().getFullYear()} Rede Brasil Ofertas. Todos os direitos reservados.</div>
          <div className="mt-2 flex items-center justify-center gap-3">
            <Link to="/politica-de-privacidade" className="hover:text-white">
              Política de Privacidade
            </Link>
            <span>•</span>
            <Link to="/termos-de-uso" className="hover:text-white">
              Termos de Uso
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function buildFallbackGroups(): PublicWhatsappGroup[] {
  return [
    { group_jid: 'geral', public_title: 'Grupo de Ofertas Geral', category_slug: 'geral', invite_link: 'https://chat.whatsapp.com/HHPnQno4O251QjqNKf3Zsq', member_count: 0 },
    { group_jid: 'fitness', public_title: 'Grupo de Ofertas Fitness', category_slug: 'esportes-e-lazer', invite_link: '#', member_count: 0 },
    { group_jid: 'casa', public_title: 'Grupo de Ofertas Casa', category_slug: 'casa-e-decoracao', invite_link: '#', member_count: 0 },
    { group_jid: 'eletro', public_title: 'Grupo de Ofertas Eletro', category_slug: 'eletronicos', invite_link: '#', member_count: 0 },
    { group_jid: 'auto', public_title: 'Grupo de Ofertas Auto', category_slug: 'automotivo', invite_link: '#', member_count: 0 },
    { group_jid: 'baby', public_title: 'Grupo de Ofertas Baby', category_slug: 'bebes', invite_link: '#', member_count: 0 },
    { group_jid: 'pet', public_title: 'Grupo de Ofertas Pet', category_slug: 'pet', invite_link: '#', member_count: 0 },
    { group_jid: 'pesca', public_title: 'Grupo de Ofertas Pesca', category_slug: 'pesca', invite_link: '#', member_count: 0 },
  ];
}
