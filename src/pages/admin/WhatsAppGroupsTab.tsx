import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Download,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Send,
  Shield,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from 'lucide-react';
import { exportAdminWhatsappGroup, getAdminWhatsappGroups, runAdminWhatsappAction } from '@/src/lib/whatsappAdmin';

type GroupRecord = {
  group_jid: string;
  subject: string;
  public_title?: string | null;
  public_description?: string | null;
  description?: string | null;
  invite_link?: string | null;
  telegram_chat_id?: string | null;
  logo_url?: string | null;
  category_slug?: string | null;
  group_type?: string | null;
  member_count: number;
  display_order?: number | null;
  capacity_limit?: number | null;
  capacity_current?: number | null;
  whatsapp_delay_minutes?: number | null;
  telegram_delay_minutes?: number | null;
  is_active: boolean;
  is_default: boolean;
  is_public?: boolean;
  is_archived?: boolean;
  send_offers: boolean;
  allow_auto_post?: boolean;
  allow_telegram_post?: boolean;
  tags?: string[] | null;
  notes?: string | null;
};

type ParticipantRecord = {
  id: string;
  participant_jid: string;
  phone_number?: string | null;
  display_name?: string | null;
};

type ActionRecord = {
  id: string;
  action_type: string;
  summary?: string | null;
  created_at: string;
};

type HealthPayload = {
  queue?: {
    pending: number;
    processing: number;
    failed: number;
    pending_oldest_minutes: number;
    blocked_pending: number;
  };
  pending_groups?: Array<{ group_jid: string; subject: string; pending: number }>;
  starving_groups?: Array<{ group_jid: string; subject: string; pending: number; last_sent_at?: string | null }>;
  throughput?: {
    sent_last_hour_total: number;
    by_group?: Array<{ group_jid: string; subject: string; sent_last_hour: number; pending: number }>;
  };
  alerts?: Array<{ type: 'info' | 'warning' | 'danger'; text: string }>;
};

const EMPTY_EDITOR = {
  subject: '',
  public_title: '',
  public_description: '',
  description: '',
  invite_link: '',
  telegram_chat_id: '',
  logo_url: '',
  category_slug: '',
  group_type: 'general',
  display_order: '100',
  capacity_limit: '',
  capacity_current: '',
  whatsapp_delay_minutes: '10',
  telegram_delay_minutes: '10',
  is_public: false,
  is_active: true,
  is_archived: false,
  is_default: false,
  send_offers: true,
  allow_auto_post: true,
  allow_telegram_post: false,
  tags: '',
  notes: '',
};

export function WhatsAppGroupsTab() {
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [groupsHasMore, setGroupsHasMore] = useState(false);
  const [groupsCursor, setGroupsCursor] = useState<string | null>(null);
  const [groupsCursorStack, setGroupsCursorStack] = useState<(string | null)[]>([]);
  const [groupsNextCursor, setGroupsNextCursor] = useState<string | null>(null);
  const [participantsHasMore, setParticipantsHasMore] = useState(false);
  const [participantsCursor, setParticipantsCursor] = useState<string | null>(null);
  const [participantsCursorStack, setParticipantsCursorStack] = useState<(string | null)[]>([]);
  const [participantsNextCursor, setParticipantsNextCursor] = useState<string | null>(null);
  const [actionsHasMore, setActionsHasMore] = useState(false);
  const [actionsCursor, setActionsCursor] = useState<string | null>(null);
  const [actionsCursorStack, setActionsCursorStack] = useState<(string | null)[]>([]);
  const [actionsNextCursor, setActionsNextCursor] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [selectedGroupJid, setSelectedGroupJid] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [editor, setEditor] = useState(EMPTY_EDITOR);
  const [createParticipants, setCreateParticipants] = useState('');
  const [importNumbers, setImportNumbers] = useState('');
  const [importDelay, setImportDelay] = useState('2500');
  const [testMessage, setTestMessage] = useState('Teste manual enviado pelo painel RedeBrasil Ofertas.');
  const [backfillLimit, setBackfillLimit] = useState('20');

  const selectedGroup = useMemo(
    () => groups.find((group) => group.group_jid === selectedGroupJid) || null,
    [groups, selectedGroupJid],
  );

  const stats = useMemo(() => {
    return {
      total: groups.length,
      active: groups.filter((group) => group.is_active && !group.is_archived).length,
      publicCount: groups.filter((group) => group.is_public && !group.is_archived).length,
      autoPost: groups.filter((group) => group.send_offers && group.allow_auto_post !== false && !group.is_archived).length,
    };
  }, [groups]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setGroupsCursor(null);
    setGroupsCursorStack([]);
    setGroupsNextCursor(null);
    setSelectedGroupJid('');
    setParticipants([]);
    setActions([]);
    setParticipantsCursor(null);
    setParticipantsCursorStack([]);
    setParticipantsNextCursor(null);
    setActionsCursor(null);
    setActionsCursorStack([]);
    setActionsNextCursor(null);
  }, [debouncedSearch]);

  useEffect(() => {
    void fetchData(selectedGroupJid);
  }, [selectedGroupJid, groupsCursor, participantsCursor, actionsCursor, debouncedSearch]);

  async function fetchData(groupJid = selectedGroupJid, nextSearch = debouncedSearch) {
    try {
      setLoading(true);
      const payload = await getAdminWhatsappGroups({
        search: nextSearch || undefined,
        group_jid: groupJid || undefined,
        group_cursor: groupsCursor || undefined,
        groups_limit: 60,
        participants_cursor: participantsCursor || undefined,
        participants_limit: 80,
        actions_cursor: actionsCursor || undefined,
        actions_limit: 20,
      });
      const nextGroups = payload?.groups || [];
      setGroups(nextGroups);
      setParticipants(payload?.participants || []);
      setActions(payload?.actions || []);
      setGroupsHasMore(Boolean(payload?.groups_has_more));
      setGroupsNextCursor(typeof payload?.groups_next_cursor === 'string' && payload.groups_next_cursor.trim() ? payload.groups_next_cursor : null);
      setParticipantsHasMore(Boolean(payload?.participants_has_more));
      setParticipantsNextCursor(typeof payload?.participants_next_cursor === 'string' && payload.participants_next_cursor.trim() ? payload.participants_next_cursor : null);
      setActionsHasMore(Boolean(payload?.actions_has_more));
      setActionsNextCursor(typeof payload?.actions_next_cursor === 'string' && payload.actions_next_cursor.trim() ? payload.actions_next_cursor : null);
      setHealth(payload?.health || null);
      setError(null);

      if (isCreateMode) return;

      if (!groupJid && nextGroups.length) {
        selectGroup(nextGroups[0], false);
        return;
      }

      if (groupJid) {
        const match = nextGroups.find((group: GroupRecord) => group.group_jid === groupJid);
        if (match) hydrateEditor(match);
      }
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar grupos.');
    } finally {
      setLoading(false);
    }
  }

  function hydrateEditor(group: GroupRecord) {
    setEditor({
      subject: group.subject || '',
      public_title: group.public_title || group.subject || '',
      public_description: group.public_description || '',
      description: group.description || '',
      invite_link: group.invite_link || '',
      telegram_chat_id: group.telegram_chat_id || '',
      logo_url: group.logo_url || '',
      category_slug: group.category_slug || '',
      group_type: group.group_type || 'general',
      display_order: String(group.display_order ?? 100),
      capacity_limit: group.capacity_limit != null ? String(group.capacity_limit) : '',
      capacity_current: group.capacity_current != null ? String(group.capacity_current) : String(group.member_count || ''),
      whatsapp_delay_minutes: String(group.whatsapp_delay_minutes ?? 10),
      telegram_delay_minutes: String(group.telegram_delay_minutes ?? 10),
      is_public: Boolean(group.is_public),
      is_active: Boolean(group.is_active),
      is_archived: Boolean(group.is_archived),
      is_default: Boolean(group.is_default),
      send_offers: Boolean(group.send_offers),
      allow_auto_post: group.allow_auto_post !== false,
      allow_telegram_post: Boolean(group.allow_telegram_post),
      tags: Array.isArray(group.tags) ? group.tags.join(', ') : '',
      notes: group.notes || '',
    });
  }

  function selectGroup(group: GroupRecord, keepCreateMode = true) {
    if (!keepCreateMode) setIsCreateMode(false);
    setParticipantsCursor(null);
    setParticipantsCursorStack([]);
    setParticipantsNextCursor(null);
    setActionsCursor(null);
    setActionsCursorStack([]);
    setActionsNextCursor(null);
    setSelectedGroupJid(group.group_jid);
    hydrateEditor(group);
  }

  function startCreateMode() {
    setIsCreateMode(true);
    setGroupsCursor(null);
    setGroupsCursorStack([]);
    setGroupsNextCursor(null);
    setParticipantsCursor(null);
    setParticipantsCursorStack([]);
    setParticipantsNextCursor(null);
    setActionsCursor(null);
    setActionsCursorStack([]);
    setActionsNextCursor(null);
    setSelectedGroupJid('');
    setParticipants([]);
    setActions([]);
    setEditor(EMPTY_EDITOR);
    setCreateParticipants('');
    setImportNumbers('');
    setError(null);
  }

  async function runAction(action: string, payload: Record<string, unknown> = {}) {
    try {
      setBusy(true);
      const result = await runAdminWhatsappAction(action, payload);
      setError(null);
      return result;
    } catch (err: any) {
      setError(err?.message || 'Falha ao executar a ação.');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup() {
    if (isCreateMode) {
      await runAction('create_group', {
        ...editor,
        participants: createParticipants.split(/\r?\n|,|;|\s+/).map((item) => item.trim()).filter(Boolean),
      });
      setIsCreateMode(false);
      await fetchData('', search);
      return;
    }

    if (!selectedGroupJid) return;
    await runAction('save_group', { group_jid: selectedGroupJid, ...editor });
    await fetchData(selectedGroupJid, search);
  }

  async function importParticipants() {
    if (!selectedGroupJid || !importNumbers.trim()) return;
    await runAction('import_participants', {
      group_jid: selectedGroupJid,
      numbers: importNumbers,
      delay_ms: Number(importDelay),
    });
    setImportNumbers('');
    await fetchData(selectedGroupJid, search);
  }

  async function exportParticipants() {
    if (!selectedGroupJid) return;
    const { blob, fileName } = await exportAdminWhatsappGroup(selectedGroupJid);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function removeParticipant(participantJid: string) {
    if (!selectedGroupJid) return;
    await runAction('remove_participant', { group_jid: selectedGroupJid, participant_jid: participantJid });
    await fetchData(selectedGroupJid, search);
  }

  return (
    <div className="space-y-4">
      <section className="ui-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">
              <MessageCircle size={12} />
              WhatsApp
            </div>
            <h2 className="mt-3 text-[28px] font-semibold text-slate-950">Gestão de grupos</h2>
            <p className="mt-1 text-sm text-slate-500">
              Organize os grupos, ajuste roteamento, delays e execute as ações operacionais sem se perder no painel.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void runAction('sync_groups').then(() => fetchData(selectedGroupJid, search))}
              disabled={busy}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {busy ? <Loader2 size={15} className="mr-2 inline animate-spin" /> : <RefreshCcw size={15} className="mr-2 inline" />}
              Sincronizar
            </button>
            <button
              onClick={() => void runAction('create_preset_groups').then(() => fetchData(selectedGroupJid, search))}
              disabled={busy}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Users size={15} className="mr-2 inline" />
              Criar grupos temáticos
            </button>
            <button
              onClick={() => void runAction('enqueue_all_segments_backfill', { limit: 10, process_now: true }).then(() => fetchData(selectedGroupJid, search))}
              disabled={busy}
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-100"
            >
              <RefreshCcw size={15} className="mr-2 inline" />
              Abastecer nichos
            </button>
            <button
              onClick={startCreateMode}
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus size={15} className="mr-2 inline" />
              Novo grupo
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <StatCard label="Total" value={stats.total} />
          <StatCard label="Ativos" value={stats.active} />
          <StatCard label="Públicos" value={stats.publicCount} />
          <StatCard label="Auto post" value={stats.autoPost} />
        </div>

        {!!health?.queue && (
          <div className="mt-3 grid gap-3 md:grid-cols-5">
            <StatCard label="Fila pendente" value={health.queue.pending || 0} />
            <StatCard label="Processando" value={health.queue.processing || 0} />
            <StatCard label="Falhas" value={health.queue.failed || 0} />
            <StatCard label="Pendente mais antigo (min)" value={health.queue.pending_oldest_minutes || 0} />
            <StatCard label="Aguardando delay" value={health.queue.blocked_pending || 0} />
          </div>
        )}

        {!!health?.alerts?.length && (
          <div className="mt-3 grid gap-2">
            {health.alerts.map((alert, index) => (
              <div
                key={`${alert.text}-${index}`}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  alert.type === 'danger'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : alert.type === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                    : 'border-blue-200 bg-blue-50 text-blue-700'
                }`}
              >
                {alert.text}
              </div>
            ))}
          </div>
        )}

        {!!health?.pending_groups?.length && (
          <div className="mt-3 rounded-2xl border border-[#ececec] bg-white p-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Top grupos com pendencia</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {health.pending_groups.map((entry) => (
                <button
                  key={entry.group_jid}
                  onClick={() => setSelectedGroupJid(entry.group_jid)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {entry.subject} · {entry.pending}
                </button>
              ))}
            </div>
          </div>
        )}

        {!!health?.throughput && (
          <div className="mt-3 rounded-2xl border border-[#ececec] bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Throughput (1h)</div>
              <div className="text-sm font-semibold text-slate-900">{health.throughput.sent_last_hour_total || 0} envios/h</div>
            </div>
            {!!health.throughput.by_group?.length && (
              <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                {health.throughput.by_group.map((entry) => (
                  <button
                    key={entry.group_jid}
                    onClick={() => setSelectedGroupJid(entry.group_jid)}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-left hover:bg-slate-100"
                  >
                    <div className="truncate text-xs font-semibold text-slate-900">{entry.subject}</div>
                    <div className="mt-1 text-[11px] text-slate-600">{entry.sent_last_hour} envios/h · {entry.pending} pend.</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {error && <div className="ui-card border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[320px,minmax(0,1fr),340px]">
        <aside className="ui-card overflow-hidden">
          <div className="border-b border-[#ececec] p-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar grupo..."
                className="h-11 w-full rounded-xl border border-[#e7e7e7] bg-[#fafafa] pl-10 pr-3 text-sm outline-none"
              />
            </div>
          </div>

          <div className="max-h-[860px] overflow-y-auto p-2">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={28} className="animate-spin text-emerald-600" />
              </div>
            ) : groups.length ? (
              groups.map((group) => (
                <button
                  key={group.group_jid}
                  onClick={() => selectGroup(group, false)}
                  className={`mb-2 w-full rounded-2xl border px-4 py-4 text-left transition ${
                    !isCreateMode && selectedGroupJid === group.group_jid
                      ? 'border-emerald-200 bg-[#edf7f1] shadow-[0_12px_26px_rgba(15,23,42,0.06)]'
                      : 'border-[#ececec] bg-white hover:border-[#dfe3e8] hover:bg-[#fafafa]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{group.public_title || group.subject}</div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {group.category_slug || 'geral'} • {group.member_count || 0} membros
                      </div>
                    </div>
                    {group.is_default && <Pill tone="blue">Padrão</Pill>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Pill>{group.is_archived ? 'Arquivado' : group.is_active ? 'Ativo' : 'Pausado'}</Pill>
                    {group.is_public && <Pill tone="green">Público</Pill>}
                  </div>
                </button>
              ))
            ) : (
              <div className="px-4 py-10 text-sm text-slate-500">Nenhum grupo encontrado.</div>
            )}
          </div>
          <div className="border-t border-[#ececec] p-2 flex items-center justify-between gap-2">
            <button
              onClick={() => {
                setGroupsCursorStack((prev) => {
                  const next = [...prev];
                  const previousCursor = next.pop() ?? null;
                  setGroupsCursor(previousCursor);
                  return next;
                });
              }}
              disabled={groupsCursorStack.length === 0}
              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
            >
              Voltar
            </button>
            <button
              onClick={() => {
                if (!groupsNextCursor) return;
                setGroupsCursorStack((prev) => [...prev, groupsCursor]);
                setGroupsCursor(groupsNextCursor);
              }}
              disabled={!groupsHasMore || !groupsNextCursor}
              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
            >
              Próximo
            </button>
          </div>
        </aside>

        <section className="ui-card overflow-hidden">
          <div className="border-b border-[#ececec] bg-[#f8fbf9] px-4 py-4">
            <div className="text-base font-semibold text-slate-950">
              {isCreateMode ? 'Novo grupo' : selectedGroup?.public_title || selectedGroup?.subject || 'Selecione um grupo'}
            </div>
            <div className="mt-1 text-xs text-slate-500 break-all">
              {isCreateMode ? 'Preencha os dados básicos para criar um grupo novo.' : selectedGroup?.group_jid || 'Nenhum grupo selecionado'}
            </div>
          </div>

          <div className="space-y-4 p-4">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr),minmax(320px,0.8fr)]">
              <div className="ui-card-muted p-4">
                <div className="mb-4 text-sm font-semibold text-slate-950">Identidade do grupo</div>

                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Nome interno">
                    <input value={editor.subject} onChange={(event) => setEditor((prev) => ({ ...prev, subject: event.target.value }))} className="input-ui" />
                  </Field>
                  <Field label="Título público">
                    <input value={editor.public_title} onChange={(event) => setEditor((prev) => ({ ...prev, public_title: event.target.value }))} className="input-ui" />
                  </Field>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <Field label="Categoria">
                    <input value={editor.category_slug} onChange={(event) => setEditor((prev) => ({ ...prev, category_slug: event.target.value }))} className="input-ui" placeholder="esportes-e-lazer" />
                  </Field>
                  <Field label="Tipo">
                    <input value={editor.group_type} onChange={(event) => setEditor((prev) => ({ ...prev, group_type: event.target.value }))} className="input-ui" placeholder="general ou segment" />
                  </Field>
                  <Field label="Ordem">
                    <input type="number" value={editor.display_order} onChange={(event) => setEditor((prev) => ({ ...prev, display_order: event.target.value }))} className="input-ui" />
                  </Field>
                </div>

                <div className="mt-3">
                  <Field label="Descrição pública">
                    <textarea value={editor.public_description} onChange={(event) => setEditor((prev) => ({ ...prev, public_description: event.target.value }))} rows={3} className="textarea-ui" />
                  </Field>
                </div>

                <div className="mt-3">
                  <Field label="Descrição interna">
                    <textarea value={editor.description} onChange={(event) => setEditor((prev) => ({ ...prev, description: event.target.value }))} rows={3} className="textarea-ui" />
                  </Field>
                </div>
              </div>

              <div className="ui-card-muted p-4">
                <div className="mb-4 text-sm font-semibold text-slate-950">Canais e links</div>

                <div className="grid gap-3">
                  <Field label="Link público">
                    <input value={editor.invite_link} onChange={(event) => setEditor((prev) => ({ ...prev, invite_link: event.target.value }))} className="input-ui" />
                  </Field>
                  <Field label="Logo do grupo">
                    <input value={editor.logo_url} onChange={(event) => setEditor((prev) => ({ ...prev, logo_url: event.target.value }))} className="input-ui" />
                  </Field>
                  <Field label="Chat ID Telegram">
                    <input value={editor.telegram_chat_id} onChange={(event) => setEditor((prev) => ({ ...prev, telegram_chat_id: event.target.value }))} className="input-ui" />
                  </Field>
                  <Field label="Tags">
                    <input value={editor.tags} onChange={(event) => setEditor((prev) => ({ ...prev, tags: event.target.value }))} className="input-ui" placeholder="vip, promo, casa" />
                  </Field>
                </div>
              </div>
            </div>

            <div className="ui-card-muted p-4">
              <div className="mb-4 text-sm font-semibold text-slate-950">Publicação e capacidade</div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Field label="Delay WhatsApp (min)">
                  <input type="number" value={editor.whatsapp_delay_minutes} onChange={(event) => setEditor((prev) => ({ ...prev, whatsapp_delay_minutes: event.target.value }))} className="input-ui" />
                </Field>
                <Field label="Delay Telegram (min)">
                  <input type="number" value={editor.telegram_delay_minutes} onChange={(event) => setEditor((prev) => ({ ...prev, telegram_delay_minutes: event.target.value }))} className="input-ui" />
                </Field>
                <Field label="Capacidade alvo">
                  <input type="number" value={editor.capacity_limit} onChange={(event) => setEditor((prev) => ({ ...prev, capacity_limit: event.target.value }))} className="input-ui" />
                </Field>
                <Field label="Capacidade atual">
                  <input type="number" value={editor.capacity_current} onChange={(event) => setEditor((prev) => ({ ...prev, capacity_current: event.target.value }))} className="input-ui" />
                </Field>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
                <Toggle label="Ativo" active={editor.is_active} onClick={() => setEditor((prev) => ({ ...prev, is_active: !prev.is_active }))} />
                <Toggle label="Público" active={editor.is_public} onClick={() => setEditor((prev) => ({ ...prev, is_public: !prev.is_public }))} />
                <Toggle label="Padrão" active={editor.is_default} onClick={() => setEditor((prev) => ({ ...prev, is_default: !prev.is_default }))} />
                <Toggle label="Arquivado" active={editor.is_archived} onClick={() => setEditor((prev) => ({ ...prev, is_archived: !prev.is_archived }))} />
                <Toggle label="Auto post" active={editor.allow_auto_post} onClick={() => setEditor((prev) => ({ ...prev, allow_auto_post: !prev.allow_auto_post }))} />
                <Toggle label="Telegram" active={editor.allow_telegram_post} onClick={() => setEditor((prev) => ({ ...prev, allow_telegram_post: !prev.allow_telegram_post }))} />
              </div>
            </div>

            <div className="ui-card-muted p-4">
              <div className="mb-4 text-sm font-semibold text-slate-950">Notas e observações</div>
              <Field label="Notas">
                <textarea value={editor.notes} onChange={(event) => setEditor((prev) => ({ ...prev, notes: event.target.value }))} rows={3} className="textarea-ui" />
              </Field>

              {isCreateMode && (
                <div className="mt-3">
                  <Field label="Primeiros participantes">
                    <textarea value={createParticipants} onChange={(event) => setCreateParticipants(event.target.value)} rows={4} className="textarea-ui" />
                  </Field>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#ececec] pt-4">
              {isCreateMode && (
                <button onClick={() => setIsCreateMode(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
                  Cancelar
                </button>
              )}
              <button onClick={() => void saveGroup()} disabled={busy} className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
                {busy ? <Loader2 size={15} className="mr-2 inline animate-spin" /> : <Save size={15} className="mr-2 inline" />}
                Salvar grupo
              </button>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="ui-card p-4">
            <div className="text-sm font-semibold text-slate-950">Ações do grupo</div>
            <div className="mt-4 grid gap-2">
              <div className="rounded-2xl border border-[#edf0f2] bg-[#f8fafc] p-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Abastecer fila</div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={backfillLimit}
                    onChange={(event) => setBackfillLimit(event.target.value)}
                    className="input-ui"
                  />
                  <button
                    onClick={() => void runAction('enqueue_group_backfill', {
                      group_jid: selectedGroupJid,
                      limit: Number(backfillLimit),
                      process_now: true,
                    }).then(() => fetchData(selectedGroupJid, search))}
                    disabled={!selectedGroupJid || busy}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Abastecer
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Puxa produtos já existentes do estoque para esse grupo e já tenta soltar a fila respeitando o delay.
                </p>
              </div>
              <ActionButton
                onClick={() => void runAction('enqueue_all_segments_backfill', {
                  limit: Number(backfillLimit),
                  process_now: true,
                  max_groups: 40,
                }).then(() => fetchData(selectedGroupJid, search))}
                disabled={busy}
                tone="amber"
              >
                Reabastecer todos os nichos
              </ActionButton>
              <ActionButton onClick={() => void runAction('refresh_participants', { group_jid: selectedGroupJid }).then(() => fetchData(selectedGroupJid, search))} disabled={!selectedGroupJid || busy}>
                Atualizar membros
              </ActionButton>
              <ActionButton onClick={() => void runAction('process_dispatch_queue', { limit: 40 }).then(() => fetchData(selectedGroupJid, search))} disabled={busy} tone="green">
                Processar fila agora
              </ActionButton>
              <ActionButton onClick={() => void runAction('refresh_invite_link', { group_jid: selectedGroupJid }).then(() => fetchData(selectedGroupJid, search))} disabled={!selectedGroupJid || busy}>
                Atualizar link
              </ActionButton>
              <ActionButton onClick={() => void runAction('apply_group_picture', { group_jid: selectedGroupJid, image_url: editor.logo_url || `${window.location.origin}/logo.png` }).then(() => fetchData(selectedGroupJid, search))} disabled={!selectedGroupJid || busy}>
                Aplicar foto
              </ActionButton>
              <ActionButton onClick={() => void runAction('set_default', { group_jid: selectedGroupJid }).then(() => fetchData(selectedGroupJid, search))} disabled={!selectedGroupJid || busy} tone="blue">
                <Shield size={12} className="mr-1 inline" />
                Definir padrão
              </ActionButton>
              <ActionButton onClick={() => void runAction('archive_group', { group_jid: selectedGroupJid }).then(() => fetchData('', search))} disabled={!selectedGroupJid || busy} tone="amber">
                <Archive size={12} className="mr-1 inline" />
                Arquivar
              </ActionButton>
              <ActionButton onClick={() => void runAction('leave_group', { group_jid: selectedGroupJid }).then(() => fetchData('', search))} disabled={!selectedGroupJid || busy} tone="red">
                Sair do grupo real
              </ActionButton>
              <ActionButton onClick={() => void runAction('delete_group_local', { group_jid: selectedGroupJid }).then(() => fetchData('', search))} disabled={!selectedGroupJid || busy} tone="red">
                <Trash2 size={12} className="mr-1 inline" />
                Excluir só do painel
              </ActionButton>
            </div>
          </section>

          <section className="ui-card p-4">
            <div className="text-sm font-semibold text-slate-950">Importar e exportar</div>
            <div className="mt-4 space-y-3">
              <Field label="Delay da importação (ms)">
                <input value={importDelay} onChange={(event) => setImportDelay(event.target.value)} type="number" className="input-ui" />
              </Field>
              <Field label="Lista de números">
                <textarea value={importNumbers} onChange={(event) => setImportNumbers(event.target.value)} rows={5} className="textarea-ui" />
              </Field>
              <div className="flex gap-2">
                <ActionButton onClick={() => void importParticipants()} disabled={!selectedGroupJid || busy} tone="green">
                  <Upload size={12} className="mr-1 inline" />
                  Importar
                </ActionButton>
                <ActionButton onClick={() => void exportParticipants()} disabled={!selectedGroupJid || busy}>
                  <Download size={12} className="mr-1 inline" />
                  Exportar
                </ActionButton>
              </div>
            </div>
          </section>

          <section className="ui-card p-4">
            <div className="text-sm font-semibold text-slate-950">Mensagem teste</div>
            <div className="mt-4 space-y-3">
              <textarea value={testMessage} onChange={(event) => setTestMessage(event.target.value)} rows={4} className="textarea-ui" />
              <ActionButton onClick={() => void runAction('send_test', { group_jid: selectedGroupJid, text: testMessage }).then(() => fetchData(selectedGroupJid, search))} disabled={!selectedGroupJid || busy} tone="blue">
                <Send size={12} className="mr-1 inline" />
                Enviar teste
              </ActionButton>
            </div>
          </section>

          <section className="ui-card p-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-950">Participantes</div>
              <span className="text-xs text-slate-500">{participants.length}</span>
            </div>
            <div className="mt-4 max-h-[220px] space-y-2 overflow-y-auto">
              {participants.length ? (
                participants.map((participant) => (
                  <div key={participant.id} className="rounded-2xl border border-[#edf0f2] bg-white p-3">
                    <div className="text-sm font-semibold text-slate-900">{participant.display_name || participant.phone_number || 'Sem nome'}</div>
                    <div className="mt-1 text-xs text-slate-500">{participant.phone_number || participant.participant_jid}</div>
                    <button onClick={() => void removeParticipant(participant.participant_jid)} className="mt-3 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">
                      <UserMinus size={11} className="mr-1 inline" />
                      Remover
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-sm text-slate-500">Sem participantes sincronizados.</div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setParticipantsCursorStack((prev) => {
                    const next = [...prev];
                    const previousCursor = next.pop() ?? null;
                    setParticipantsCursor(previousCursor);
                    return next;
                  });
                }}
                disabled={participantsCursorStack.length === 0}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
              >
                Voltar
              </button>
              <button
                onClick={() => {
                  if (!participantsNextCursor) return;
                  setParticipantsCursorStack((prev) => [...prev, participantsCursor]);
                  setParticipantsCursor(participantsNextCursor);
                }}
                disabled={!participantsHasMore || !participantsNextCursor}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
              >
                Próximo
              </button>
            </div>
          </section>

          <section className="ui-card p-4">
            <div className="text-sm font-semibold text-slate-950">Histórico</div>
            <div className="mt-4 max-h-[220px] space-y-2 overflow-y-auto">
              {actions.length ? (
                actions.map((entry) => (
                  <div key={entry.id} className="rounded-2xl border border-[#edf0f2] bg-white p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{entry.action_type.replaceAll('_', ' ')}</div>
                    <div className="mt-1 text-sm text-slate-800">{entry.summary || 'Sem resumo.'}</div>
                    <div className="mt-1 text-[11px] text-slate-400">{formatDateTime(entry.created_at)}</div>
                  </div>
                ))
              ) : (
                <div className="text-sm text-slate-500">Sem ações registradas.</div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setActionsCursorStack((prev) => {
                    const next = [...prev];
                    const previousCursor = next.pop() ?? null;
                    setActionsCursor(previousCursor);
                    return next;
                  });
                }}
                disabled={actionsCursorStack.length === 0}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
              >
                Voltar
              </button>
              <button
                onClick={() => {
                  if (!actionsNextCursor) return;
                  setActionsCursorStack((prev) => [...prev, actionsCursor]);
                  setActionsCursor(actionsNextCursor);
                }}
                disabled={!actionsHasMore || !actionsNextCursor}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
              >
                Próximo
              </button>
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</div>
      <div className="mt-2 text-3xl font-semibold text-slate-950">{value}</div>
    </div>
  );
}

function Toggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-2xl border px-3 py-3 text-left transition ${
        active ? 'border-emerald-200 bg-emerald-50' : 'border-[#e7e7e7] bg-white hover:border-slate-300'
      }`}
    >
      <div className="text-xs font-semibold text-slate-900">{label}</div>
      <div className={`mt-1 text-[11px] ${active ? 'text-emerald-700' : 'text-slate-500'}`}>{active ? 'Ligado' : 'Desligado'}</div>
    </button>
  );
}

function Pill({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'blue' | 'green' }) {
  const className =
    tone === 'blue'
      ? 'border-blue-200 bg-blue-50 text-blue-700'
      : tone === 'green'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-slate-200 bg-slate-50 text-slate-600';
  return <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${className}`}>{children}</span>;
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = 'default',
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'blue' | 'green' | 'amber' | 'red';
}) {
  const className =
    tone === 'blue'
      ? 'border-blue-200 bg-blue-50 text-blue-700'
      : tone === 'green'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : tone === 'amber'
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : tone === 'red'
      ? 'border-red-200 bg-red-50 text-red-700'
      : 'border-slate-200 bg-white text-slate-700';

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-xl border px-3 py-2 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

function formatDateTime(value: string) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed);
}
