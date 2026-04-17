import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ExternalLink, MessageCircle, X } from 'lucide-react';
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
  const [selectedGroupJid, setSelectedGroupJid] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    try {
      setLoading(true);
      const nextGroups = await getPublicWhatsappGroups();
      setGroups(mergeGroupsWithCatalog(nextGroups));
      setError(null);
    } catch (err: any) {
      setGroups(buildFallbackGroups());
      setError(err?.message || 'Falha ao carregar grupos.');
    } finally {
      setLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (!sortedGroups.length) return;
    if (!selectedGroupJid || !sortedGroups.some((group) => group.group_jid === selectedGroupJid)) {
      setSelectedGroupJid(sortedGroups[0].group_jid);
    }
  }, [selectedGroupJid, sortedGroups]);

  const selectedGroup = useMemo(() => {
    if (!sortedGroups.length) return null;
    return sortedGroups.find((group) => group.group_jid === selectedGroupJid) || sortedGroups[0];
  }, [selectedGroupJid, sortedGroups]);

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

            <div className="fixed inset-0 z-[121] flex items-end justify-center p-2.5 md:items-center md:p-6">
              <motion.div
                initial={{ opacity: 0, y: 28, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 18, scale: 0.98 }}
                transition={{ type: 'spring', damping: 24, stiffness: 220 }}
                className="w-full max-w-[420px] md:max-w-[560px] overflow-hidden rounded-[24px] md:rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,0.28)] max-h-[86vh] md:max-h-none"
              >
                <div className="border-b border-slate-100 bg-[linear-gradient(135deg,#f5fff9_0%,#ffffff_58%,#f8fbff_100%)] px-4 py-3 md:px-5 md:py-5 shrink-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
                        <MessageCircle size={12} />
                        WhatsApp oficial
                      </div>
                      <h3 className="display-section mt-2.5 text-[1.08rem] leading-tight text-slate-950 md:mt-3 md:text-[1.5rem]">
                        Escolha um grupo para receber as ofertas
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-slate-500 md:mt-1.5 md:text-sm">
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

                <div className="overflow-y-auto p-4 md:p-5">
                  {error && (
                    <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      {error}
                    </div>
                  )}

                  <div className="md:hidden space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                        {loading && !sortedGroups.length
                          ? Array.from({ length: 6 }).map((_, index) => (
                              <div key={index} className="h-9 animate-pulse rounded-full bg-slate-100" />
                            ))
                          : sortedGroups.map((group) => {
                              const isActive = selectedGroup?.group_jid === group.group_jid;
                              return (
                                <button
                                  key={group.group_jid}
                                  type="button"
                                  onClick={() => setSelectedGroupJid(group.group_jid)}
                                  className={`rounded-full border px-2.5 py-2 text-[12px] font-bold transition-colors ${
                                    isActive
                                      ? 'border-emerald-500 bg-emerald-500 text-white'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  {compactGroupTitle(group)}
                                </button>
                              );
                            })}
                    </div>

                    {selectedGroup && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                          Nicho selecionado
                        </div>
                        <div className="mt-1 text-[16px] font-semibold leading-tight text-slate-900">
                          {selectedGroup.public_title || selectedGroup.subject || 'Grupo oficial'}
                        </div>
                        {selectedGroup.public_description && (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500 line-clamp-2">
                            {selectedGroup.public_description}
                          </p>
                        )}
                        <GroupJoinButton
                          className="mt-3 w-full justify-center"
                          group={selectedGroup}
                          closeWhatsAppGroupsModal={closeWhatsAppGroupsModal}
                        />
                      </div>
                    )}
                  </div>

                  <div className="hidden md:block space-y-3">
                    {loading && !sortedGroups.length
                      ? Array.from({ length: 4 }).map((_, index) => (
                          <div key={index} className="h-[92px] animate-pulse rounded-[22px] bg-slate-100" />
                        ))
                      : sortedGroups.map((group) => (
                          <a
                            key={group.group_jid}
                            href={group.invite_link && group.invite_link !== '#' ? group.invite_link || '#' : undefined}
                            target={group.invite_link && group.invite_link !== '#' ? '_blank' : undefined}
                            rel={group.invite_link && group.invite_link !== '#' ? 'noreferrer' : undefined}
                            onClick={(event) => {
                              const hasInvite = Boolean(group.invite_link && group.invite_link !== '#');
                              if (!hasInvite) {
                                event.preventDefault();
                                return;
                              }
                              trackWhatsAppClick();
                              closeWhatsAppGroupsModal();
                            }}
                            className={`group flex items-center justify-between gap-3 rounded-[18px] border px-4 py-2.5 transition-all ${
                              group.invite_link && group.invite_link !== '#'
                                ? 'border-slate-200 bg-slate-50 hover:-translate-y-0.5 hover:border-emerald-200 hover:bg-emerald-50/60'
                                : 'cursor-default border-slate-200 bg-slate-50/70 opacity-80'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold tracking-tight text-slate-900">
                                {group.public_title || group.subject || 'Grupo oficial'}
                              </div>
                            </div>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ${
                                group.invite_link && group.invite_link !== '#'
                                  ? 'bg-[var(--color-cta)] text-white transition-colors group-hover:bg-[var(--color-cta-dark)]'
                                  : 'border border-slate-200 bg-white text-slate-500'
                              }`}
                            >
                              {group.invite_link && group.invite_link !== '#' ? 'Entrar' : 'Em breve'}
                              {group.invite_link && group.invite_link !== '#' ? <ArrowRight size={14} /> : null}
                            </span>
                          </a>
                        ))}
                  </div>
                </div>

                {SITE_INFO.telegramUrl && (
                  <div className="border-t border-slate-100 px-4 py-3 md:px-5 md:py-4 shrink-0">
                    <a
                      href={SITE_INFO.telegramUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={closeWhatsAppGroupsModal}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563eb] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                    >
                      Nosso grupo no Telegram
                      <ExternalLink size={15} />
                    </a>
                  </div>
                )}
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </WhatsAppGroupsModalContext.Provider>
  );
}

function compactGroupTitle(group: PublicWhatsappGroup) {
  const raw = String(group.public_title || group.subject || 'Grupo oficial').trim();
  return raw
    .replace(/^grupo de ofertas\s*/i, '')
    .replace(/^grupo\s*/i, '')
    .trim() || raw;
}

function GroupJoinButton({
  group,
  closeWhatsAppGroupsModal,
  className = '',
}: {
  group: PublicWhatsappGroup;
  closeWhatsAppGroupsModal: () => void;
  className?: string;
}) {
  const hasInvite = Boolean(group.invite_link && group.invite_link !== '#');
  if (!hasInvite) {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-500 ${className}`}>
        Em breve
      </span>
    );
  }

  return (
    <a
      href={group.invite_link || '#'}
      target="_blank"
      rel="noreferrer"
      onClick={() => {
        trackWhatsAppClick();
        closeWhatsAppGroupsModal();
      }}
      className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--color-cta)] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--color-cta-dark)] ${className}`}
    >
      Entrar
      <ArrowRight size={14} />
    </a>
  );
}

export function useWhatsAppGroupsModal() {
  const context = useContext(WhatsAppGroupsModalContext);
  if (!context) {
    throw new Error('useWhatsAppGroupsModal must be used within WhatsAppGroupsModalProvider');
  }
  return context;
}

function mergeGroupsWithCatalog(groups: PublicWhatsappGroup[]) {
  const realGroups = Array.isArray(groups) ? groups : [];
  if (realGroups.length) return realGroups;
  return buildFallbackGroups();
}

function buildFallbackGroups(): PublicWhatsappGroup[] {
  return [
    {
      group_jid: 'geral',
      subject: 'Ofertas RedeBrasil #1',
      public_title: 'Ofertas RedeBrasil #1',
      public_description: 'Receba ofertas verificadas em um único grupo oficial.',
      invite_link: SITE_INFO.whatsappUrl,
      category_slug: 'geral',
      display_order: 1,
    },
  ];
}
