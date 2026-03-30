import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { 
  Plus, Key, Brain, RefreshCcw, Trash2, ShieldCheck, 
  ShieldAlert, AlertTriangle, Search, Info, Cpu, CheckCircle2,
  AlertCircle, Loader2, Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AIKey {
  id: string;
  provider: string;
  key_value: string;
  status: string;
  usage_count: number;
  quota_limit: number;
  last_used_at: string;
  last_error_msg?: string;
  created_at: string;
}

export function AIKeysTab() {
  const [keys, setKeys] = useState<AIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [search, setSearch] = useState('');
  
  const [newKey, setNewKey] = useState({
    provider: 'gemini',
    key_value: '',
    quota_limit: 1500
  });

  // ⚙️ AI Settings State
  const [aiSettings, setAiSettings] = useState<any>({
    ai_correct_titles: true,
    ai_auto_category: true,
    ai_caption_jokes: false,
    ai_eco_mode: true
  });

  useEffect(() => {
    fetchKeys();
    fetchAISettings();
  }, []);

  async function fetchAISettings() {
    const { data } = await supabase.from('settings').select('*').eq('id', 'global').single();
    if (data) {
      setAiSettings({
        ai_correct_titles: data.ai_correct_titles ?? true,
        ai_auto_category: data.ai_auto_category ?? true,
        ai_caption_jokes: data.ai_caption_jokes ?? false,
        ai_eco_mode: data.ai_eco_mode ?? true
      });
    }
  }

  async function updateAISetting(field: string, value: boolean) {
    setAiSettings((prev: any) => ({ ...prev, [field]: value }));
    await supabase.from('settings').update({ [field]: value }).eq('id', 'global');
  }

  // 🧩 Switch Component
  function AIControlSwitch({ label, description, field }: { label: string, description: string, field: string }) {
    const enabled = aiSettings[field];
    return (
      <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-2xl hover:bg-white transition-all group">
         <div>
            <p className="text-sm font-black text-slate-800 tracking-tight">{label}</p>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{description}</p>
         </div>
         <button 
           onClick={() => updateAISetting(field, !enabled)}
           className={`w-12 h-6 rounded-full transition-all relative ${enabled ? 'bg-indigo-600' : 'bg-slate-200'}`}
         >
            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${enabled ? 'left-7' : 'left-1'}`} />
         </button>
      </div>
    );
  }

  async function fetchKeys() {
    setLoading(true);
    const { data, error } = await supabase
      .from('ai_keys')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (!error && data) setKeys(data);
    setLoading(false);
  }

  async function handleAddKey(e: React.FormEvent) {
    e.preventDefault();
    if (!newKey.key_value) return;

    const { error } = await supabase
      .from('ai_keys')
      .insert([newKey]);

    if (!error) {
      setShowAddModal(false);
      setNewKey({ provider: 'gemini', key_value: '', quota_limit: 1500 });
      fetchKeys();
    } else {
      alert('Erro ao adicionar chave: ' + error.message);
    }
  }

  async function toggleStatus(id: string, currentStatus: string) {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    await supabase.from('ai_keys').update({ status: newStatus }).eq('id', id);
    fetchKeys();
  }

  async function deleteKey(id: string) {
    if (!window.confirm('Certeza que deseja remover esta chave?')) return;
    await supabase.from('ai_keys').delete().eq('id', id);
    fetchKeys();
  }

  const filteredKeys = keys.filter(k => 
    k.key_value.toLowerCase().includes(search.toLowerCase()) || 
    k.provider.toLowerCase().includes(search.toLowerCase())
  );

  const stats = {
    total: keys.length,
    active: keys.filter(k => k.status === 'active').length,
    quota_hit: keys.filter(k => k.status === 'quota_hit').length
  };

  if (loading && keys.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 📊 Header com Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
               <Cpu size={24} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Total de Chaves</p>
              <h3 className="text-2xl font-black text-slate-800">{stats.total}</h3>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
               <ShieldCheck size={24} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Ativas / Prontas</p>
              <h3 className="text-2xl font-black text-slate-800">{stats.active}</h3>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-50 text-red-600 rounded-xl">
               <AlertTriangle size={24} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Cota Estourada</p>
              <h3 className="text-2xl font-black text-slate-800">{stats.quota_hit}</h3>
            </div>
          </div>
        </div>
      </div>

      {/* 🔍 Ações e Busca */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Buscar por valor ou provedor..." 
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-100 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 transition-all shadow-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button 
          onClick={() => setShowAddModal(true)}
          className="w-full md:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-gray-900 border border-white/10 text-white rounded-xl font-bold text-sm hover:bg-slate-800 transition-all shadow-lg active:scale-95"
        >
          <Plus size={18} /> Adicionar Nova Chave
        </button>
      </div>

      {/* 🧠 AI Optimization Settings */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
            <Brain size={20} />
          </div>
          <div>
            <h3 className="font-black text-slate-800 tracking-tight">Configurações de Automação</h3>
            <p className="text-xs text-slate-500 font-medium tracking-tight">Defina como a inteligência artificial deve agir nos novos produtos</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
           <AIControlSwitch 
             label="Corrigir Títulos" 
             description="Limpa nomes de produtos"
             field="ai_correct_titles"
           />
           <AIControlSwitch 
             label="Ajustar Categorias" 
             description="Organização automática"
             field="ai_auto_category"
           />
           <AIControlSwitch 
             label="Copy Criativa" 
             description="Piadinhas nos posts"
             field="ai_caption_jokes"
           />
           <AIControlSwitch 
             label="Modo Econômico" 
             description="Consumo mínimo de IA"
             field="ai_eco_mode"
           />
        </div>
      </div>

      {/* 🚀 AI Batch Reconcile Section */}
      <AIReconcilePanel />

      {/* 📝 Lista de Chaves */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-50">
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Provedor</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Valor da Chave</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest text-center">Uso / Cota</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Status</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400 italic">Nenhuma chave encontrada...</td>
                </tr>
              ) : (
                filteredKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-gray-50/30 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                         <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Brain size={16} />
                         </div>
                         <span className="font-bold text-slate-800 capitalize text-sm">{k.provider}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <code className="bg-gray-50 px-2 py-1 rounded text-xs text-gray-500 font-mono tracking-tighter">
                          {k.key_value.substring(0, 10)}...{k.key_value.substring(k.key_value.length - 4)}
                        </code>
                        <button 
                          onClick={() => {
                            navigator.clipboard.writeText(k.key_value);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1.5 bg-white border border-gray-100 rounded-lg shadow-sm text-gray-400 hover:text-gray-900 transition-all"
                        >
                          <Info size={14} />
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-center gap-1.5">
                         <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-1000 ${
                                (k.usage_count / k.quota_limit) > 0.8 ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, (k.usage_count / k.quota_limit) * 100)}%` }}
                            />
                         </div>
                         <span className="text-[10px] font-black text-gray-400 uppercase">
                            {k.usage_count} / {k.quota_limit}
                         </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       {k.status === 'active' ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-100">
                             <CheckCircle2 size={10} /> Ativa
                          </div>
                       ) : k.status === 'quota_hit' ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-50 text-red-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-100">
                             <AlertCircle size={10} /> Cota Hit
                          </div>
                       ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-gray-50 text-gray-400 rounded-full text-[10px] font-black uppercase tracking-widest border border-gray-100">
                             <ShieldAlert size={10} /> Inativa
                          </div>
                       )}
                       {k.last_error_msg && (
                         <div className="text-[9px] text-red-400 mt-1 max-w-[120px] truncate" title={k.last_error_msg}>
                            Err: {k.last_error_msg}
                         </div>
                       )}
                    </td>
                    <td className="px-6 py-4 text-right">
                       <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => toggleStatus(k.id, k.status)}
                            className="p-2 bg-white border border-gray-100 rounded-xl shadow-sm text-gray-400 hover:text-indigo-600 transition-all"
                            title={k.status === 'active' ? 'Pausar' : 'Ativar'}
                          >
                             <RefreshCcw size={16} />
                          </button>
                          <button 
                            onClick={() => deleteKey(k.id)}
                            className="p-2 bg-white border border-gray-100 rounded-xl shadow-sm text-gray-400 hover:text-red-600 transition-all"
                            title="Remover"
                          >
                             <Trash2 size={16} />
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

      {/* 🪟 Modal Adicionar */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" 
               onClick={() => setShowAddModal(false)} 
             />
             <motion.div 
               initial={{ opacity: 0, scale: 0.95, y: 20 }}
               animate={{ opacity: 1, scale: 1, y: 0 }}
               exit={{ opacity: 0, scale: 0.95, y: 20 }}
               className="relative w-full max-w-lg bg-white rounded-[40px] p-8 shadow-2xl border border-white/10"
             >
                <div className="flex items-center gap-4 mb-8">
                   <div className="w-12 h-12 bg-gray-900 text-white rounded-2xl flex items-center justify-center shadow-lg">
                      <Key size={24} />
                   </div>
                   <div>
                      <h2 className="text-2xl font-black text-slate-800 tracking-tight">Nova Chave de API</h2>
                      <p className="text-sm text-slate-500 font-medium tracking-tight">Integre um novo provedor de inteligência artificial</p>
                   </div>
                </div>

                <form onSubmit={handleAddKey} className="space-y-6">
                   <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Provedor</label>
                         <select 
                           value={newKey.provider}
                           onChange={(e) => setNewKey({...newKey, provider: e.target.value})}
                           className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-bold focus:ring-4 focus:ring-primary/10 transition-all"
                         >
                            <option value="gemini">Google Gemini</option>
                            <option value="openai">OpenAI (GPT)</option>
                            <option value="claude">Claude (Anthropic)</option>
                         </select>
                      </div>
                      <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Limite Diário</label>
                         <input 
                           type="number" 
                           value={newKey.quota_limit}
                           onChange={(e) => setNewKey({...newKey, quota_limit: parseInt(e.target.value)})}
                           className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-bold focus:ring-4 focus:ring-primary/10 transition-all"
                         />
                      </div>
                   </div>

                   <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Valor da Chave</label>
                      <textarea 
                        required
                        placeholder="Ex: AIzaSyD..."
                        value={newKey.key_value}
                        onChange={(e) => setNewKey({...newKey, key_value: e.target.value})}
                        className="w-full px-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-mono focus:ring-4 focus:ring-primary/10 transition-all min-h-[100px] resize-none"
                      />
                   </div>

                   <div className="flex items-center gap-3 pt-4">
                      <button 
                        type="button"
                        onClick={() => setShowAddModal(false)}
                        className="flex-1 py-4 bg-slate-50 text-slate-500 font-black text-sm rounded-2xl hover:bg-slate-100 transition-all active:scale-95"
                      >
                         Cancelar
                      </button>
                      <button 
                        type="submit"
                        className="flex-[2] py-4 bg-gray-900 border border-white/10 text-white font-black text-sm rounded-2xl hover:bg-slate-800 transition-all shadow-xl active:scale-95"
                      >
                         Salvar Configuração
                      </button>
                   </div>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// 🚀 Componente de Processamento em Massa
function AIReconcilePanel() {
  const [totalProducts, setTotalProducts] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [skippedCount, setSkippedCount] = useState(0);
  const [mode, setMode] = useState<'full' | 'categories' | null>(null);
  const [changedCount, setChangedCount] = useState(0);

  async function runBatch(selectedMode: 'full' | 'categories') {
    const label = selectedMode === 'categories' ? 'corrigir APENAS as categorias' : 'auditar títulos e categorias';
    if (!window.confirm(`Deseja ${label} de todos os produtos? A IA processará todos em sequência.`)) return;

    setMode(selectedMode);
    setIsProcessing(true);
    setProcessedCount(0);
    setSkippedCount(0);
    setChangedCount(0);
    setStatus('Buscando produtos...');

    try {
      if (selectedMode === 'categories') {
        setStatus('Buscando produtos sem categoria...');
        const res = await fetch('/api/ai-backfill-categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force: false, limit: 500 })
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'Falha no backfill de categorias');

        setTotalProducts(result.total || 0);
        setChangedCount(result.updated || 0);
        setSkippedCount(result.skipped || 0);
        setProcessedCount(0);
        setStatus(`✅ ${result.message || 'Categorias ajustadas com sucesso!'}`);
      } else {
        const { data: products } = await supabase.from('products').select('id, name');
        if (!products) throw new Error('Erro ao buscar produtos');
        
        setTotalProducts(products.length);
        setStatus(`Preparando ${products.length} produtos...`);

        for (const p of products) {
          try {
            const endpoint = '/api/ai-process';
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ productId: p.id })
            });
            const result = await res.json();
            
            if (result.from_cache) setSkippedCount(prev => prev + 1);
            else setProcessedCount(prev => prev + 1);
            setStatus(`🧠 ${p.name.substring(0, 35)}...`);
          } catch (e) {
            console.error('Batch Item Fail:', e);
          }
        }
        setStatus('✅ Concluído com sucesso!');
      }
    } catch (err: any) {
      alert('Erro: ' + err.message);
      setStatus('Erro no processamento.');
    } finally {
      setIsProcessing(false);
    }
  }

  const done = mode === 'categories' ? (changedCount + skippedCount) : (processedCount + skippedCount);
  const pct = totalProducts > 0 ? Math.round((done / totalProducts) * 100) : 0;

  return (
    <div className="bg-slate-900 rounded-[32px] border border-white/10 shadow-2xl p-8 text-white relative overflow-hidden group">
       <div className="absolute -right-8 -top-8 text-white/5 group-hover:scale-110 transition-transform duration-700">
          <RefreshCcw size={160} />
       </div>

       <div className="relative z-10">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
             <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-indigo-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
                   <RefreshCcw size={24} className={isProcessing ? 'animate-spin' : ''} />
                </div>
                <div>
                   <h3 className="text-xl font-black tracking-tight">Auditoria Retroativa de IA</h3>
                   <p className="text-xs text-slate-400 font-medium tracking-tight">Processe produtos já postados em massa</p>
                </div>
             </div>

             <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
               {/* Botão: Apenas Categorias (econômico) */}
               <button 
                 onClick={() => runBatch('categories')}
                 disabled={isProcessing}
                 className="px-6 py-4 bg-emerald-500 text-white rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-emerald-400 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
               >
                 {isProcessing && mode === 'categories' ? <Loader2 className="animate-spin" size={14} /> : <Zap size={14} className="fill-white" />}
                 Só Categorias
               </button>

               {/* Botão: Auditoria Completa */}
               <button 
                 onClick={() => runBatch('full')}
                 disabled={isProcessing}
                 className="px-6 py-4 bg-white text-slate-900 rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-slate-100 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
               >
                 {isProcessing && mode === 'full' ? <Loader2 className="animate-spin" size={14} /> : <Brain size={14} />}
                 Auditoria Completa
               </button>
             </div>
          </div>

          {/* Legenda dos modos */}
          {!isProcessing && !status && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                <p className="text-emerald-400 font-black text-[10px] uppercase tracking-widest mb-1">⚡ Só Categorias</p>
                <p className="text-slate-400 text-[11px]">Prompt mínimo — gasta menos tokens. Ideal para corrigir categorias erradas sem reprocessar títulos.</p>
              </div>
              <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                <p className="text-indigo-400 font-black text-[10px] uppercase tracking-widest mb-1">🧠 Auditoria Completa</p>
                <p className="text-slate-400 text-[11px]">Corrige títulos + categorias. Usa cache para não reprocessar o que já foi otimizado antes.</p>
              </div>
            </div>
          )}

          {isProcessing && (
             <motion.div 
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               className="mt-8 space-y-3"
             >
                <div className="flex items-baseline justify-between mb-1">
                   <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest truncate max-w-[70%]">{status}</span>
                   <span className="text-xs font-black text-white">{pct}%</span>
                </div>
                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                   <div 
                     className={`h-full transition-all duration-300 shadow-sm ${mode === 'categories' ? 'bg-emerald-500 shadow-emerald-500/50' : 'bg-indigo-500 shadow-indigo-500/50'}`}
                     style={{ width: `${pct}%` }}
                   />
                </div>
                <div className="flex gap-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                   <span>Faltam: {totalProducts - done}</span>
                   {mode === 'categories' ? (
                     <>
                       <span className="text-emerald-400">Alterados: {changedCount}</span>
                       <span className="text-slate-500">Sem mudança: {skippedCount}</span>
                     </>
                   ) : (
                     <>
                       <span className="text-emerald-400">Processados: {processedCount}</span>
                       <span className="text-sky-400">Pelo Cache: {skippedCount}</span>
                     </>
                   )}
                </div>
             </motion.div>
          )}

          {!isProcessing && status && (
            <p className="mt-4 text-xs text-emerald-400 font-bold">{status}</p>
          )}
       </div>
    </div>
  );
}
