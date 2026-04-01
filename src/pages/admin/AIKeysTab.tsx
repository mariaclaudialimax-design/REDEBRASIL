import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { AnimatePresence, motion } from 'motion/react';
import { Brain, CheckCircle2, Key, Loader2, Plus, RefreshCcw, Search, Trash2, X, Zap } from 'lucide-react';

interface AIKey {
  id: string;
  provider: string;
  key_value: string;
  status: string;
  usage_count: number;
  quota_limit: number;
  last_error_msg?: string;
}

export function AIKeysTab() {
  const [keys, setKeys] = useState<AIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [search, setSearch] = useState('');
  const [newKey, setNewKey] = useState({ provider: 'gemini', key_value: '', quota_limit: 1500 });
  const [savingKey, setSavingKey] = useState(false);
  const [savingAISettings, setSavingAISettings] = useState(false);
  const [aiSettings, setAiSettings] = useState<any>({
    ai_correct_titles: true,
    ai_auto_category: true,
    ai_caption_jokes: false,
    ai_eco_mode: true,
  });
  const [savedAiSettings, setSavedAiSettings] = useState<any>({
    ai_correct_titles: true,
    ai_auto_category: true,
    ai_caption_jokes: false,
    ai_eco_mode: true,
  });
  const [keysError, setKeysError] = useState<string | null>(null);

  useEffect(() => {
    fetchKeys();
    fetchAISettings();
  }, []);

  async function fetchAISettings() {
    const { data } = await supabase.from('settings').select('*').eq('id', 'global').single();
    if (data) {
      const next = {
        ai_correct_titles: data.ai_correct_titles ?? true,
        ai_auto_category: data.ai_auto_category ?? true,
        ai_caption_jokes: data.ai_caption_jokes ?? false,
        ai_eco_mode: data.ai_eco_mode ?? true,
      };
      setAiSettings(next);
      setSavedAiSettings(next);
    }
  }

  function updateAISetting(field: string, value: boolean) {
    setAiSettings((prev: any) => ({ ...prev, [field]: value }));
  }

  const hasPendingAISettingsChanges =
    JSON.stringify(aiSettings) !== JSON.stringify(savedAiSettings);

  function applySavedAISettings(next: {
    ai_correct_titles: boolean;
    ai_auto_category: boolean;
    ai_caption_jokes: boolean;
    ai_eco_mode: boolean;
  }) {
    setSavedAiSettings(next);
    setAiSettings(next);
  }

  function extractMissingColumns(message: string) {
    const matches = Array.from(message.matchAll(/Could not find the '([^']+)' column/g));
    return Array.from(new Set(matches.map((m) => m[1]).filter(Boolean)));
  }

  async function handleSaveAISettings() {
    setSavingAISettings(true);
    try {
      // Garante registro base
      await supabase.from('settings').upsert({ id: 'global' });

      const fieldsToSave = {
        ai_correct_titles: !!aiSettings.ai_correct_titles,
        ai_auto_category: !!aiSettings.ai_auto_category,
        ai_caption_jokes: !!aiSettings.ai_caption_jokes,
        ai_eco_mode: !!aiSettings.ai_eco_mode,
      };

      const { error: directError } = await supabase
        .from('settings')
        .upsert({ id: 'global', ...fieldsToSave }, { onConflict: 'id' });

      if (directError) {
        const missingColumns = extractMissingColumns(String(directError.message || ''));
        if (missingColumns.length > 0) {
          const sql = missingColumns
            .map((col) => `alter table public.settings add column if not exists ${col} boolean default false;`)
            .join('\n');
          alert(
            `Faltam colunas no Banco de Dados para salvar a automação IA:\n- ${missingColumns.join(
              '\n- ',
            )}\n\nRode este SQL no Supabase:\n${sql}`,
          );
          return;
        }
        throw new Error(directError.message || 'Falha ao salvar automação IA.');
      }

      applySavedAISettings(fieldsToSave);
      return;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const response = await fetch('/api/ai-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fieldsToSave),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const result = await response.json().catch(() => ({} as any));
      if (!response.ok) {
        throw new Error(result?.error || 'Falha ao salvar automação IA.');
      }

      const nextSavedFromApi = {
        ai_correct_titles: fieldsToSave.ai_correct_titles,
        ai_auto_category: fieldsToSave.ai_auto_category,
        ai_caption_jokes: fieldsToSave.ai_caption_jokes,
        ai_eco_mode: fieldsToSave.ai_eco_mode,
      };
      setSavedAiSettings(nextSavedFromApi);
      setAiSettings(nextSavedFromApi);

      const missingColumnsFromApi = Array.isArray(result?.missing_columns) ? result.missing_columns : [];
      if (missingColumnsFromApi.length > 0) {
        const uniqueCols = Array.from(new Set(missingColumnsFromApi.map((v: string) => String(v))));
        const sql = uniqueCols
          .map((col) => `alter table public.settings add column if not exists ${col} boolean default false;`)
          .join('\n');
        alert(
          `Algumas colunas ainda não existem no Supabase e não puderam ser salvas:\n- ${uniqueCols.join(
            '\n- ',
          )}\n\nRode este SQL no Supabase:\n${sql}`,
        );
      }
      return;

      const nextSaved = { ...savedAiSettings };
      const missingColumns: string[] = [];

      for (const [field, value] of Object.entries(fieldsToSave)) {
        const { error } = await supabase.from('settings').update({ [field]: value }).eq('id', 'global');

        if (error) {
          const message = String(error.message || '');
          const missingMatch = message.match(/Could not find the '([^']+)' column/);
          if (missingMatch?.[1]) {
            missingColumns.push(missingMatch[1]);
            continue;
          }
          throw error;
        }

        (nextSaved as any)[field] = value;
      }

      setSavedAiSettings(nextSaved);
      setAiSettings(nextSaved);

      if (missingColumns.length > 0) {
        const uniqueCols = Array.from(new Set(missingColumns));
        const sql = uniqueCols
          .map((col) => `alter table public.settings add column if not exists ${col} boolean default false;`)
          .join('\n');
        alert(
          `Algumas colunas ainda não existem no Supabase e não puderam ser salvas:\n- ${uniqueCols.join(
            '\n- ',
          )}\n\nRode este SQL no Supabase:\n${sql}`,
        );
      }
    } catch (error: any) {
      const message =
        String(error?.name || '') === 'AbortError'
          ? 'Timeout ao salvar automação IA. Tente novamente.'
          : error?.message || 'Erro desconhecido';
      alert(`Erro ao salvar automação IA: ${message}`);
    } finally {
      setSavingAISettings(false);
    }
  }

  async function fetchKeys() {
    setLoading(true);
    setKeysError(null);
    try {
      const { data, error } = await supabase.from('ai_keys').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      if (data) setKeys(data as AIKey[]);
    } catch (error: any) {
      setKeysError(error?.message || 'Falha ao carregar chaves de IA.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddKey(e: React.FormEvent) {
    e.preventDefault();
    if (!newKey.key_value?.trim()) {
      alert('Informe o valor da chave IA.');
      return;
    }

    setSavingKey(true);
    try {
      const draftKey = {
        provider: newKey.provider,
        key_value: newKey.key_value.trim(),
        quota_limit: newKey.quota_limit,
      };

      const response = await fetch('/api/ai-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: draftKey.provider,
          key_value: draftKey.key_value,
          quota_limit: draftKey.quota_limit,
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result?.error || 'Falha ao salvar chave IA.');
      }

      // Atualização imediata da tabela sem depender de refresh da página.
      const createdKey = {
        id: result?.key?.id || crypto.randomUUID(),
        provider: result?.key?.provider || draftKey.provider,
        key_value: draftKey.key_value,
        status: result?.key?.status || 'active',
        usage_count: result?.key?.usage_count || 0,
        quota_limit: result?.key?.quota_limit || draftKey.quota_limit,
      } as AIKey;
      setKeys((prev) => [createdKey, ...prev]);
      setSearch('');

      setShowAddModal(false);
      setNewKey({ provider: 'gemini', key_value: '', quota_limit: 1500 });
      // Sincroniza com banco para evitar qualquer divergência de estado local.
      await fetchKeys();
      setTimeout(() => {
        fetchKeys();
      }, 500);
    } catch (error: any) {
      alert('Erro ao adicionar chave: ' + (error?.message || 'Erro desconhecido'));
    } finally {
      setSavingKey(false);
    }
  }

  async function toggleStatus(id: string, currentStatus: string) {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    await supabase.from('ai_keys').update({ status: newStatus }).eq('id', id);
    fetchKeys();
  }

  async function deleteKey(id: string) {
    if (!window.confirm('Remover esta chave?')) return;
    await supabase.from('ai_keys').delete().eq('id', id);
    fetchKeys();
  }

  const filteredKeys = keys.filter(
    (k) => k.key_value.toLowerCase().includes(search.toLowerCase()) || k.provider.toLowerCase().includes(search.toLowerCase()),
  );

  const stats = {
    total: keys.length,
    active: keys.filter((k) => k.status === 'active').length,
    quota_hit: keys.filter((k) => k.status === 'quota_hit').length,
  };

  if (loading && keys.length === 0) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="animate-spin text-blue-600" size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Ativas" value={stats.active} />
        <StatCard label="Cota estourada" value={stats.quota_hit} />
      </div>

      {keysError && (
        <div className="ui-card p-3 border border-red-200 bg-red-50 text-xs text-red-700">
          {keysError}
        </div>
      )}

      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:w-96">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por valor ou provedor..."
            className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button onClick={() => setShowAddModal(true)} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
          <Plus size={16} /> Adicionar chave
        </button>
      </div>

      <div className="ui-card p-4 space-y-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <button
            onClick={handleSaveAISettings}
            disabled={!hasPendingAISettingsChanges || savingAISettings}
            className="ui-btn-secondary px-3 py-2 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {savingAISettings ? (
              <>
                <Loader2 size={12} className="animate-spin" /> Salvando...
              </>
            ) : (
              <>
                <CheckCircle2 size={12} /> Salvar alterações
              </>
            )}
          </button>
        </div>
        <h3 className="text-sm font-semibold text-slate-900">Automação IA</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <ToggleRow label="Corrigir títulos" field="ai_correct_titles" aiSettings={aiSettings} onToggle={updateAISetting} />
          <ToggleRow label="Auto categoria" field="ai_auto_category" aiSettings={aiSettings} onToggle={updateAISetting} />
          <ToggleRow label="Copy criativa" field="ai_caption_jokes" aiSettings={aiSettings} onToggle={updateAISetting} />
          <ToggleRow label="Modo econômico" field="ai_eco_mode" aiSettings={aiSettings} onToggle={updateAISetting} />
        </div>
      </div>

      <AIReconcilePanel />

      <div className="ui-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-[#efefef] bg-[#fafafa]">
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Provedor</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Chave</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Uso</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Status</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-sm text-slate-500 text-center">
                    Nenhuma chave encontrada.
                  </td>
                </tr>
              ) : (
                filteredKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-[#fafafa]">
                    <td className="px-5 py-4 text-sm font-semibold text-slate-900 capitalize">{k.provider}</td>
                    <td className="px-5 py-4">
                      <code className="rounded-md bg-[#f3f3f3] px-2 py-1 text-xs text-slate-600">
                        {k.key_value.substring(0, 10)}...{k.key_value.substring(k.key_value.length - 4)}
                      </code>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {k.usage_count} / {k.quota_limit}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-semibold ${
                          k.status === 'active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : k.status === 'quota_hit'
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-[#e7e7e7] bg-[#f3f3f3] text-slate-600'
                        }`}
                      >
                        {k.status}
                      </span>
                      {k.last_error_msg && <div className="mt-1 text-[10px] text-red-500 line-clamp-1">{k.last_error_msg}</div>}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => toggleStatus(k.id, k.status)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                          <RefreshCcw size={14} className="mx-auto" />
                        </button>
                        <button onClick={() => deleteKey(k.id)} className="h-8 w-8 rounded-md border border-[#f2d4d4] text-red-600 hover:bg-red-50">
                          <Trash2 size={14} className="mx-auto" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAddModal(false)} className="absolute inset-0 bg-slate-900/35" />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="relative w-full max-w-lg ui-card overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#efefef] px-5 py-4">
                <h3 className="text-base font-semibold text-slate-900">Nova chave IA</h3>
                <button onClick={() => setShowAddModal(false)} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                  <X size={14} className="mx-auto" />
                </button>
              </div>
              <form onSubmit={handleAddKey} className="p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <SelectField
                    label="Provedor"
                    value={newKey.provider}
                    onChange={(v) => setNewKey({ ...newKey, provider: v })}
                    options={['gemini', 'openai', 'claude']}
                  />
                  <Field
                    label="Limite diário"
                    type="number"
                    value={String(newKey.quota_limit)}
                    onChange={(v) => setNewKey({ ...newKey, quota_limit: parseInt(v, 10) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Valor da chave</label>
                  <textarea
                    required
                    value={newKey.key_value}
                    onChange={(e) => setNewKey({ ...newKey, key_value: e.target.value })}
                    className="w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 py-2 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white min-h-[90px]"
                  />
                </div>
                <button type="submit" disabled={savingKey} className="ui-btn-primary w-full px-4 py-2.5 text-sm hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed">
                  {savingKey ? <Loader2 size={16} className="animate-spin" /> : <Key size={16} />} {savingKey ? 'Salvando...' : 'Salvar chave'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToggleRow({
  label,
  field,
  aiSettings,
  onToggle,
}: {
  label: string;
  field: string;
  aiSettings: any;
  onToggle: (field: string, value: boolean) => void;
}) {
  const enabled = aiSettings[field];
  return (
    <button onClick={() => onToggle(field, !enabled)} className="ui-card-muted px-3 py-2.5 flex items-center justify-between">
      <span className="text-xs font-semibold text-slate-700">{label}</span>
      <span
        className={`h-6 min-w-6 rounded-md border flex items-center justify-center ${
          enabled ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#dddddd] bg-white text-slate-400'
        }`}
      >
        {enabled && <CheckCircle2 size={12} />}
      </span>
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
  options: string[];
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
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="ui-card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function AIReconcilePanel() {
  const [totalProducts, setTotalProducts] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [skippedCount, setSkippedCount] = useState(0);
  const [mode, setMode] = useState<'full' | 'categories' | null>(null);
  const [changedCount, setChangedCount] = useState(0);

  async function runBatch(selectedMode: 'full' | 'categories') {
    const label = selectedMode === 'categories' ? 'corrigir somente categorias' : 'auditar títulos e categorias';
    if (!window.confirm(`Deseja ${label} para todos os produtos?`)) return;

    setMode(selectedMode);
    setIsProcessing(true);
    setProcessedCount(0);
    setSkippedCount(0);
    setChangedCount(0);
    setStatus('Iniciando...');

    try {
      if (selectedMode === 'categories') {
        const pageSize = 500;
        let offset = 0;
        let scannedTotal = 0;
        let updatedTotal = 0;
        let skippedTotal = 0;
        let hasMore = true;

        while (hasMore) {
          setStatus(`Auditando lote ${Math.floor(offset / pageSize) + 1}...`);
          const res = await fetch('/api/ai-backfill-categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              limit: pageSize,
              offset,
              scan_mode: 'audit',
              force_ai: true,
            }),
          });
          const result = await res.json();
          if (!res.ok) throw new Error(result.error || 'Falha no backfill');

          scannedTotal += result.scanned || 0;
          updatedTotal += result.updated || 0;
          skippedTotal += result.skipped || 0;
          setTotalProducts(scannedTotal);
          setChangedCount(updatedTotal);
          setSkippedCount(skippedTotal);

          hasMore = !!result.has_more;
          offset = result.next_offset || offset + pageSize;
          if ((result.scanned || 0) === 0) break;
        }

        setStatus('Concluído.');
      } else {
        const { data: products } = await supabase.from('products').select('id, name');
        if (!products) throw new Error('Erro ao buscar produtos');
        setTotalProducts(products.length);
        for (const p of products) {
          try {
            const res = await fetch('/api/ai-process', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ productId: p.id }),
            });
            const result = await res.json();
            if (result.from_cache) setSkippedCount((prev) => prev + 1);
            else setProcessedCount((prev) => prev + 1);
            setStatus(`Processando: ${String(p.name).slice(0, 30)}...`);
          } catch (e) {
            console.error(e);
          }
        }
        setStatus('Concluído.');
      }
    } catch (err: any) {
      alert('Erro: ' + err.message);
      setStatus('Erro no processamento.');
    } finally {
      setIsProcessing(false);
    }
  }

  const done = mode === 'categories' ? changedCount + skippedCount : processedCount + skippedCount;
  const pct = totalProducts > 0 ? Math.round((done / totalProducts) * 100) : 0;

  return (
    <div className="ui-card p-4 space-y-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Auditoria retroativa IA</h3>
          <p className="text-xs text-slate-500">Processa produtos antigos com heurística reforçada e Gemini para corrigir títulos e categorias</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => runBatch('categories')} disabled={isProcessing} className="ui-btn-secondary px-3 py-2 text-xs border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
            <Zap size={12} /> Só categorias
          </button>
          <button onClick={() => runBatch('full')} disabled={isProcessing} className="ui-btn-secondary px-3 py-2 text-xs">
            <Brain size={12} /> Completa
          </button>
        </div>
      </div>

      {(isProcessing || status) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">{status || 'Executando...'}</span>
            <span className="font-semibold text-slate-900">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#ececec] overflow-hidden">
            <div className={`h-full ${mode === 'categories' ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="text-[11px] text-slate-500">
            {mode === 'categories'
              ? `Alterados: ${changedCount} | Sem mudança: ${skippedCount}`
              : `Processados: ${processedCount} | Cache: ${skippedCount}`}
          </div>
        </div>
      )}
    </div>
  );
}
