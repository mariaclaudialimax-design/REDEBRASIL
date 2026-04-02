import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ExternalLink, MessageCircle, Users, X } from 'lucide-react';
import { getPublicWhatsappGroups, type PublicWhatsappGroup } from '@/src/lib/whatsappGroups';
import { SITE_INFO } from '@/src/lib/site';
import { trackWhatsAppClick } from '@/src/lib/tracking';

type WhatsAppGroupsModalContextValue = {
  openWhatsAppGroupsModal: () => void;
  closeWhatsAppGroupsModal: () => void;
};

const WhatsAppGroupsModalContext = createContext<WhatsAppGroupsModalContextValue | null>(null);

export function WhatsAppGroupsModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<PublicWhatsappGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const loadGroups = useCallback(async () => {
    if (hasLoaded) return;
    try {
      setLoading(true);
      const nextGroups = await getPublicWhatsappGroups();
      setGroups(Array.isArray(nextGroups) && nextGroups.length ? nextGroups : buildFallbackGroups());
      setError(null);
    } catch (err: any) {
      setGroups(buildFallbackGroups());
      setError(err?.message || 'Falha ao carregar grupos.');
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  }, [hasLoaded]);

  const openWhatsAppGroupsModal = useCallback(() => {
    setOpen(true);
  }, []);

  const closeWhatsAppGroupsModal = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (open) {
      void loadGroups();
    }
  }, [open, loadGroups]);

  useEffect(() => {
    if (!open) return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const sortedGroups = useMemo(() => {
    return [...groups].sort((a, b) => {
      const aOrder = a.display_order ?? 999;
      const bOrder = b.display_order ?? 999;
      return aOrder - bOrder;
    });
  }, [groups]);

  return (
    <WhatsAppGroupsModalContext.Provider value={{ openWhatsAppGroupsModal, closeWhatsAppGroupsModal }}>
      {children}

      <AnimatePresence>
        {open && (
          <>
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeWhatsAppGroupsModal}
              className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-[2px]"
              aria-label="Fechar seletor de grupos"
            />

            <div className="fixed inset-0 z-[121] flex items-end justify-center p-3 md:items-center md:p-6">
              <motion.div
                initial={{ opacity: 0, y: 28, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 18, scale: 0.98 }}
                transition={{ type: 'spring', damping: 24, stiffness: 220 }}
                className="w-full max-w-[560px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,0.28)]"
              >
                <div className="border-b border-slate-100 bg-[linear-gradient(135deg,#f5fff9_0%,#ffffff_58%,#f8fbff_100%)] px-4 py-4 md:px-5 md:py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
                        <MessageCircle size={12} />
                        WhatsApp oficial
                      </div>
                      <h3 className="display-section mt-3 text-[1.22rem] text-slate-950 md:text-[1.5rem]">
                        Escolha um grupo para receber as ofertas
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                        Entre direto em uma comunidade oficial sem sair perdido do fluxo do site.
                      </p>
                    </div>

                    <button
                      onClick={closeWhatsAppGroupsModal}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50"
                      aria-label="Fechar seletor"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                <div className="max-h-[68vh] overflow-y-auto p-4 md:p-5">
                  {error && (
                    <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      {error}
                    </div>
                  )}

                  <div className="space-y-3">
                    {loading && !sortedGroups.length
                      ? Array.from({ length: 4 }).map((_, index) => (
                          <div key={index} className="h-[92px] animate-pulse rounded-[22px] bg-slate-100" />
                        ))
                      : sortedGroups.map((group) => (
                          <a
                            key={group.group_jid}
                            href={group.invite_link || '#'}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => {
                              trackWhatsAppClick();
                              closeWhatsAppGroupsModal();
                            }}
                            className="group flex items-center justify-between gap-3 rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4 transition-all hover:-translate-y-0.5 hover:border-emerald-200 hover:bg-emerald-50/60"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold leading-snug text-slate-900">
                                {group.public_title || group.subject || 'Grupo oficial'}
                              </div>
                              <div className="mt-1 text-xs leading-relaxed text-slate-500">
                                {group.public_description || 'Receba ofertas e promoções direto no WhatsApp.'}
                              </div>
                              {typeof group.member_count === 'number' && group.member_count > 0 && (
                                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                                  <Users size={12} />
                                  {group.member_count.toLocaleString('pt-BR')} membros
                                </div>
                              )}
                            </div>

                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--color-cta)] px-3.5 py-2 text-xs font-bold text-white transition-colors group-hover:bg-[var(--color-cta-dark)]">
                              Entrar
                              <ArrowRight size={14} />
                            </span>
                          </a>
                        ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 px-4 py-4 md:px-5">
                  <Link
                    to={SITE_INFO.whatsappHubPath}
                    onClick={closeWhatsAppGroupsModal}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    Ver todas as comunidades
                    <ExternalLink size={15} />
                  </Link>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </WhatsAppGroupsModalContext.Provider>
  );
}

export function useWhatsAppGroupsModal() {
  const context = useContext(WhatsAppGroupsModalContext);
  if (!context) {
    throw new Error('useWhatsAppGroupsModal must be used within WhatsAppGroupsModalProvider');
  }
  return context;
}

function buildFallbackGroups(): PublicWhatsappGroup[] {
  return [
    {
      group_jid: 'geral',
      subject: 'Grupo de Ofertas Geral',
      public_title: 'Grupo de Ofertas Geral',
      public_description: 'As melhores promoções do dia em um só lugar.',
      invite_link: SITE_INFO.whatsappUrl,
      display_order: 1,
    },
  ];
}
