import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { exportAdminWhatsappGroup, getAdminWhatsappGroups, runAdminWhatsappAction } from '@/src/lib/whatsappAdmin';

type GroupRecord = {
  group_jid: string;
  subject: string;
  description?: string | null;
  member_count: number;
  is_active: boolean;
  is_default: boolean;
  send_offers: boolean;
  send_coupons: boolean;
  send_manual: boolean;
  tags?: string[] | null;
  notes?: string | null;
};

type ParticipantRecord = {
  id: string;
  participant_jid: string;
  phone_number?: string | null;
  display_name?: string | null;
  role?: string | null;
  source?: string | null;
};

type ActionRecord = {
  id: string;
  action_type: string;
  status: string;
  summary?: string | null;
  created_at: string;
};

const EMPTY_EDITOR = {
  subject: '',
  description: '',
  is_active: true,
  is_default: false,
  send_offers: true,
  send_coupons: false,
  send_manual: true,
  tags: '',
  notes: '',
};

export function WhatsAppGroupsTab() {
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [selectedGroupJid, setSelectedGroupJid] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(EMPTY_EDITOR);
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [createParticipants, setCreateParticipants] = useState('');
  const [importNumbers, setImportNumbers] = useState('');
  const [importDelay, setImportDelay] = useState('2500');
  const [testMessage, setTestMessage] = useState('Teste manual enviado pelo painel RedeBrasil Ofertas.');

  const selectedGroup = useMemo(
    () => groups.find((group) => group.group_jid === selectedGroupJid) || null,
    [groups, selectedGroupJid],
  );

  const summary = useMemo(() => ({
    totalGroups: groups.length,
    activeGroups: groups.filter((group) => group.is_active).length,
    offerGroups: groups.filter((group) => group.send_offers).length,
    totalParticipants: groups.reduce((acc, group) => acc + Number(group.member_count || 0), 0),
  }), [groups]);

  useEffect(() => {
    void fetchData(selectedGroupJid);
  }, [selectedGroupJid]);

  async function fetchData(groupJid = selectedGroupJid, nextSearch = search) {
    try {
      setLoading(true);
      const payload = await getAdminWhatsappGroups({
        search: nextSearch || undefined,
        group_jid: groupJid || undefined,
      });
      const nextGroups = payload?.groups || [];
      setGroups(nextGroups);
      setParticipants(payload?.participants || []);
      setActions(payload?.actions || []);
      setError(null);

      if (!groupJid && nextGroups.length && !isCreateMode) {
        selectGroup(nextGroups[0], false);
      } else if (groupJid) {
        const current = nextGroups.find((group: GroupRecord) => group.group_jid === groupJid);
        if (current && !isCreateMode) hydrateEditor(current);
      }
    } catch (err: any) {
      console.error('WhatsApp load error:', err);
      setError(err?.message || 'Falha ao carregar grupos.');
    } finally {
      setLoading(false);
    }
  }

  function hydrateEditor(group: GroupRecord) {
    setEditor({
      subject: group.subject || '',
      description: group.description || '',
      is_active: Boolean(group.is_active),
      is_default: Boolean(group.is_default),
      send_offers: Boolean(group.send_offers),
      send_coupons: Boolean(group.send_coupons),
      send_manual: Boolean(group.send_manual),
      tags: Array.isArray(group.tags) ? group.tags.join(', ') : '',
      notes: group.notes || '',
    });
  }

  function selectGroup(group: GroupRecord, keepMode = true) {
    if (!keepMode) setIsCreateMode(false);
    setSelectedGroupJid(group.group_jid);
    hydrateEditor(group);
  }

  function startCreateMode() {
    setIsCreateMode(true);
    setSelectedGroupJid('');
    setParticipants([]);
    setActions([]);
    setEditor(EMPTY_EDITOR);
    setCreateParticipants('');
  }

  async function runAction(action: string, payload: Record<string, unknown> = {}, options?: { keepError?: boolean }) {
    try {
      setBusy(true);
      const result = await runAdminWhatsappAction(action, payload);
      if (!options?.keepError) setError(null);
      return result;
    } catch (err: any) {
      setError(err?.message || 'Falha ao executar ação.');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGroup() {
    if (isCreateMode) {
      await runAction('create_group', {
        ...editor,
        participants: createParticipants.split(/\r?\n|,|;|\s+/).map((item) => item.trim()).filter(Boolean),
      });
    } else if (selectedGroupJid) {
      await runAction('save_group', { group_jid: selectedGroupJid, ...editor });
    }
    setIsCreateMode(false);
    await fetchData(selectedGroupJid, search);
  }

  async function handleImportParticipants() {
    if (!selectedGroupJid) return;
    const payload = await runAction('import_participants', {
      group_jid: selectedGroupJid,
      numbers: importNumbers,
      delay_ms: Number(importDelay),
    }, { keepError: true });
    if (payload?.truncated) {
      setError(`O lote seguro atual processou ${payload.attempted} de ${payload.total_received} números.`);
    }
    setImportNumbers('');
    await fetchData(selectedGroupJid, search);
  }

  async function handleExportParticipants() {
    if (!selectedGroupJid) return;
    try {
      setBusy(true);
      const { blob, fileName } = await exportAdminWhatsappGroup(selectedGroupJid);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'Falha ao exportar participantes.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="ui-card space-y-4 p-4 md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-[#dcf1e7] bg-[#edf9f2] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700">
              <MessageCircle size={12} />
              WhatsApp
            </div>
            <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">Operação de grupos</h2>
            <p className="mt-1 text-xs text-slate-500">Sincronize a Evolution, gerencie grupos ativos e rode importações em lote com atraso seguro.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => runAction('sync_groups').then(() => fetchData(selectedGroupJid, search))} disabled={busy} className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCcw size={14} />}
              Sincronizar Evolution
            </button>
            <button onClick={startCreateMode} className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              <Plus size={14} />
              Novo grupo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <StatCard label="Grupos mapeados" value={summary.totalGroups} icon={<MessageCircle size={15} />} />
          <StatCard label="Grupos ativos" value={summary.activeGroups} icon={<CheckCircle2 size={15} />} />
          <StatCard label="Recebem ofertas" value={summary.offerGroups} icon={<Send size={15} />} />
          <StatCard label="Participantes locais" value={summary.totalParticipants} icon={<Users size={15} />} />
        </div>
      </div>

      {error && (
        <div className="ui-card flex items-center gap-2 border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <ShieldAlert size={14} />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px,minmax(0,1fr)]">
        <div className="ui-card overflow-hidden">
          <form onSubmit={(event) => { event.preventDefault(); void fetchData(selectedGroupJid, search); }} className="border-b border-[#efefef] p-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome, descrição ou JID..." className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white" />
            </div>
          </form>
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 className="animate-spin text-emerald-600" size={28} /></div>
          ) : (
            <div className="max-h-[720px] overflow-y-auto">
              {groups.map((group) => (
                <button key={group.group_jid} onClick={() => selectGroup(group, false)} className={`w-full border-b border-[#f0f0f0] px-4 py-4 text-left transition-colors ${selectedGroupJid === group.group_jid && !isCreateMode ? 'bg-emerald-50/70' : 'hover:bg-[#fafafa]'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{group.subject}</div>
                      <div className="mt-1 break-all text-[11px] text-slate-500">{group.group_jid}</div>
                    </div>
                    {group.is_default && <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold uppercase text-blue-700">Padrão</span>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <MiniPill tone={group.is_active ? 'green' : 'gray'}>{group.is_active ? 'Ativo' : 'Pausado'}</MiniPill>
                    <MiniPill tone={group.send_offers ? 'blue' : 'gray'}>{group.send_offers ? 'Ofertas ON' : 'Ofertas OFF'}</MiniPill>
                    <MiniPill tone="gray">{group.member_count || 0} membros</MiniPill>
                  </div>
                </button>
              ))}
              {!groups.length && <div className="px-4 py-10 text-center text-sm text-slate-500">Nenhum grupo encontrado ainda. Sincronize a Evolution ou crie o primeiro grupo.</div>}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="ui-card space-y-4 p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{isCreateMode ? 'Novo grupo' : selectedGroup?.subject || 'Detalhes do grupo'}</h3>
                <p className="mt-1 text-xs text-slate-500">{isCreateMode ? 'Crie o grupo na Evolution e já traga os primeiros participantes.' : 'Edite regras de envio, descrição e status operacional do grupo.'}</p>
              </div>
              {!isCreateMode && selectedGroup && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => runAction('set_default', { group_jid: selectedGroupJid }).then(() => fetchData(selectedGroupJid, search))} disabled={busy} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Tornar padrão</button>
                  <button onClick={() => runAction('refresh_participants', { group_jid: selectedGroupJid }).then(() => fetchData(selectedGroupJid, search))} disabled={busy} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Atualizar membros</button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Nome do grupo"><input type="text" value={editor.subject} onChange={(event) => setEditor((prev) => ({ ...prev, subject: event.target.value }))} className="h-11 w-full rounded-md border border-[#e1e1e1] bg-white px-3 text-sm outline-none focus:border-emerald-300" /></Field>
              <Field label="Tags internas"><input type="text" value={editor.tags} onChange={(event) => setEditor((prev) => ({ ...prev, tags: event.target.value }))} placeholder="vip, ofertas, nicho..." className="h-11 w-full rounded-md border border-[#e1e1e1] bg-white px-3 text-sm outline-none focus:border-emerald-300" /></Field>
            </div>

            <Field label="Descrição do grupo"><textarea value={editor.description} onChange={(event) => setEditor((prev) => ({ ...prev, description: event.target.value }))} rows={4} className="w-full rounded-md border border-[#e1e1e1] bg-white px-3 py-3 text-sm outline-none focus:border-emerald-300" /></Field>
            <Field label="Notas operacionais"><textarea value={editor.notes} onChange={(event) => setEditor((prev) => ({ ...prev, notes: event.target.value }))} rows={3} placeholder="Ex.: grupo de atacado, só envia cupons, time responsável..." className="w-full rounded-md border border-[#e1e1e1] bg-white px-3 py-3 text-sm outline-none focus:border-emerald-300" /></Field>
            {isCreateMode && <Field label="Primeiros números (opcional)"><textarea value={createParticipants} onChange={(event) => setCreateParticipants(event.target.value)} rows={4} placeholder="Cole telefones separados por linha, vírgula ou espaço" className="w-full rounded-md border border-[#e1e1e1] bg-white px-3 py-3 text-sm outline-none focus:border-emerald-300" /></Field>}

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
              <Toggle label="Grupo ativo" active={editor.is_active} onClick={() => setEditor((prev) => ({ ...prev, is_active: !prev.is_active }))} />
              <Toggle label="Grupo padrão" active={editor.is_default} onClick={() => setEditor((prev) => ({ ...prev, is_default: !prev.is_default }))} />
              <Toggle label="Recebe ofertas" active={editor.send_offers} onClick={() => setEditor((prev) => ({ ...prev, send_offers: !prev.send_offers }))} />
              <Toggle label="Recebe cupons" active={editor.send_coupons} onClick={() => setEditor((prev) => ({ ...prev, send_coupons: !prev.send_coupons }))} />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {isCreateMode && <button onClick={() => { setIsCreateMode(false); if (selectedGroup) hydrateEditor(selectedGroup); }} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>}
              <button onClick={() => void handleSaveGroup()} disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {isCreateMode ? 'Criar grupo' : 'Salvar grupo'}
              </button>
            </div>
          </div>

          {!isCreateMode && selectedGroup && (
            <>
              <div className="ui-card space-y-4 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Importação controlada</h3>
                    <p className="mt-1 text-xs text-slate-500">Importa em sequência com atraso entre números. O lote atual é limitado para reduzir risco operacional.</p>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700">
                    <AlertTriangle size={12} />
                    Delay seguro
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr),160px]">
                  <Field label="Lista de números"><textarea value={importNumbers} onChange={(event) => setImportNumbers(event.target.value)} rows={6} placeholder="55 85999999999&#10;55 11999999999&#10;..." className="w-full rounded-md border border-[#e1e1e1] bg-white px-3 py-3 text-sm outline-none focus:border-emerald-300" /></Field>
                  <Field label="Delay por número (ms)"><input type="number" min={1000} max={15000} step={500} value={importDelay} onChange={(event) => setImportDelay(event.target.value)} className="h-11 w-full rounded-md border border-[#e1e1e1] bg-white px-3 text-sm outline-none focus:border-emerald-300" /></Field>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button onClick={() => void handleExportParticipants()} disabled={busy} className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Download size={14} />Exportar números</button>
                  <button onClick={() => void handleImportParticipants()} disabled={busy || !importNumbers.trim()} className="inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Importar com delay</button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr),320px]">
                <div className="ui-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[#efefef] px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Participantes locais</h3>
                      <p className="mt-1 text-xs text-slate-500">Base sincronizada para busca, exportação e operações manuais.</p>
                    </div>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase text-slate-600">{participants.length} itens</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left">
                      <thead><tr className="border-b border-[#efefef] bg-[#fafafa]"><th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Contato</th><th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Função</th><th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Origem</th><th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Ação</th></tr></thead>
                      <tbody className="divide-y divide-[#f0f0f0]">
                        {participants.map((participant) => (
                          <tr key={participant.id}>
                            <td className="px-4 py-3"><div className="text-sm font-semibold text-slate-900">{participant.display_name || participant.phone_number || 'Sem nome'}</div><div className="mt-1 text-xs text-slate-500">{participant.phone_number || participant.participant_jid}</div></td>
                            <td className="px-4 py-3 text-xs text-slate-600">{participant.role || '-'}</td>
                            <td className="px-4 py-3 text-xs text-slate-600">{participant.source || '-'}</td>
                            <td className="px-4 py-3 text-right"><button onClick={() => void runAction('remove_participant', { group_jid: selectedGroupJid, participant_jid: participant.participant_jid }).then(() => fetchData(selectedGroupJid, search))} disabled={busy} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={12} />Remover</button></td>
                          </tr>
                        ))}
                        {!participants.length && <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">Nenhum participante sincronizado ainda.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="ui-card space-y-3 p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Teste manual</h3>
                      <p className="mt-1 text-xs text-slate-500">Dispare uma mensagem simples para validar conexão e permissões do grupo.</p>
                    </div>
                    <textarea value={testMessage} onChange={(event) => setTestMessage(event.target.value)} rows={5} className="w-full rounded-md border border-[#e1e1e1] bg-white px-3 py-3 text-sm outline-none focus:border-emerald-300" />
                    <button onClick={() => void runAction('send_test', { group_jid: selectedGroupJid, text: testMessage }).then(() => fetchData(selectedGroupJid, search))} disabled={busy} className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}Enviar teste</button>
                  </div>

                  <div className="ui-card p-4">
                    <div><h3 className="text-sm font-semibold text-slate-900">Histórico recente</h3><p className="mt-1 text-xs text-slate-500">Ações administrativas registradas para este grupo.</p></div>
                    <div className="mt-3 space-y-2">
                      {actions.map((entry) => (
                        <div key={entry.id} className="rounded-md border border-[#ececec] bg-[#fafafa] px-3 py-3">
                          <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{entry.action_type}</span><MiniPill tone={entry.status === 'success' ? 'green' : 'amber'}>{entry.status}</MiniPill></div>
                          <div className="mt-1 text-sm text-slate-800">{entry.summary || 'Sem resumo.'}</div>
                          <div className="mt-2 text-[11px] text-slate-500">{new Date(entry.created_at).toLocaleString('pt-BR')}</div>
                        </div>
                      ))}
                      {!actions.length && <div className="rounded-md border border-dashed border-[#e2e2e2] px-3 py-6 text-center text-xs text-slate-500">Sem ações registradas para este grupo ainda.</div>}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <div className="rounded-lg border border-[#ececec] bg-white px-4 py-4"><div className="flex items-center justify-between gap-3"><span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</span><span className="text-slate-400">{icon}</span></div><div className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{value}</div></div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-2"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>{children}</label>;
}

function Toggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return <button onClick={onClick} className={`rounded-md border px-3 py-3 text-left ${active ? 'border-emerald-200 bg-emerald-50' : 'border-[#e1e1e1] bg-white'}`}><div className="text-xs font-semibold text-slate-900">{label}</div><div className={`mt-1 text-[11px] ${active ? 'text-emerald-700' : 'text-slate-500'}`}>{active ? 'Ativo' : 'Desligado'}</div></button>;
}

function MiniPill({ children, tone }: { children: React.ReactNode; tone: 'green' | 'blue' | 'gray' | 'amber' }) {
  const className = tone === 'green' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : tone === 'blue' ? 'border-blue-200 bg-blue-50 text-blue-700' : tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-slate-600';
  return <span className={`rounded-md border px-2 py-1 text-[10px] font-semibold uppercase ${className}`}>{children}</span>;
}
