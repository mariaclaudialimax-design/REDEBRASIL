import React, { useEffect, useMemo, useState } from 'react';
import { getAdminEmailAudience, runAdminEmailAudienceAction } from '@/src/lib/emailAudience';
import { CheckCircle2, Loader2, Mail, Search, Send, Users, XCircle } from 'lucide-react';

type AudienceRecord = {
  id: string;
  email: string;
  full_name?: string | null;
  source: string;
  account_status: 'lead' | 'registered';
  newsletter_status: 'not_subscribed' | 'pending' | 'subscribed' | 'unsubscribed';
  marketing_consent: boolean;
  last_seen_at?: string | null;
  created_at?: string | null;
};

export function EmailAudienceTab() {
  const [records, setRecords] = useState<AudienceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    fetchAudience();
  }, [statusFilter]);

  async function fetchAudience() {
    try {
      setLoading(true);
      const response = await getAdminEmailAudience({ newsletter_status: statusFilter || undefined });
      setRecords(response?.records || []);
      setError(null);
    } catch (err: any) {
      console.error('Audience load error:', err);
      setError(err?.message || 'Erro ao carregar audiência.');
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return records;
    return records.filter((record) =>
      [record.email, record.full_name || '', record.source].join(' ').toLowerCase().includes(term)
    );
  }, [records, search]);

  async function handleAction(id: string, action: 'resend_confirmation' | 'mark_subscribed' | 'unsubscribe') {
    try {
      setActionLoadingId(id);
      await runAdminEmailAudienceAction(id, action);
      await fetchAudience();
    } catch (err: any) {
      console.error('Audience action error:', err);
      setError(err?.message || 'Erro ao executar ação.');
    } finally {
      setActionLoadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
            <Mail size={12} />
            E-mail
          </div>
          <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">
            Base de contatos: {records.length}
          </h2>
          <p className="mt-1 text-xs text-slate-500">Usuários capturados por cadastro, login e futuras inscrições.</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          <div className="relative w-full sm:w-80">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por e-mail, nome ou origem..."
              className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
          >
            <option value="">Todos os status</option>
            <option value="subscribed">Inscritos</option>
            <option value="not_subscribed">Não inscritos</option>
            <option value="pending">Pendentes</option>
            <option value="unsubscribed">Descadastrados</option>
          </select>
        </div>
      </div>

      <div className="ui-card overflow-hidden">
        {error && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="animate-spin text-blue-600" size={28} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-[#efefef] bg-[#fafafa]">
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Contato</th>
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Origem</th>
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Conta</th>
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Newsletter</th>
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Ações</th>
                  <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-right">Última atividade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f0]">
                {filtered.map((record) => (
                  <tr key={record.id} className="hover:bg-[#fafafa]">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-md border border-[#e7e7e7] bg-[#f3f3f3] flex items-center justify-center text-slate-500">
                          <Users size={16} />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{record.full_name || 'Sem nome'}</div>
                          <div className="mt-0.5 text-xs text-slate-500">{record.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600">{record.source}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-md px-2 py-1 text-[10px] font-semibold uppercase ${
                        record.account_status === 'registered'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {record.account_status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-md px-2 py-1 text-[10px] font-semibold uppercase ${
                        record.newsletter_status === 'subscribed'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : record.newsletter_status === 'unsubscribed'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : record.newsletter_status === 'pending'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {record.newsletter_status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleAction(record.id, 'resend_confirmation')}
                          disabled={actionLoadingId === record.id}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Send size={12} />
                          Reenviar
                        </button>
                        <button
                          onClick={() => handleAction(record.id, 'mark_subscribed')}
                          disabled={actionLoadingId === record.id}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <CheckCircle2 size={12} />
                          Inscrever
                        </button>
                        <button
                          onClick={() => handleAction(record.id, 'unsubscribe')}
                          disabled={actionLoadingId === record.id}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <XCircle size={12} />
                          Descadastrar
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right text-xs text-slate-500">
                      {record.last_seen_at ? new Date(record.last_seen_at).toLocaleString('pt-BR') : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
