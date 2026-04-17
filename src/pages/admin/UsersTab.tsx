import React, { useEffect, useRef, useState } from 'react';
import { Profile } from '@/src/types';
import { Edit2, Loader2, Mail, Plus, Search, Shield, User, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

async function fetchAdminApi(pathAndQuery: string, options: RequestInit = {}) {
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const cloudflareUrl = `/api${normalizedPath}`;

  const session = JSON.parse(localStorage.getItem('cf-worker-auth') || 'null');
  const accessToken = session?.access_token || '';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as any || {})
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(cloudflareUrl, { 
    ...options,
    headers,
    cache: 'no-store'
  });
  
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload?.success !== false) {
    return payload;
  }
  
  throw new Error(payload?.error || `Falha em ${normalizedPath} (HTTP ${response.status}).`);
}

export function UsersTab({ currentUser, selfOnly }: { currentUser?: any; selfOnly?: boolean }) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newUser, setNewUser] = useState({
    email: '',
    username: '',
    full_name: '',
    role: 'user',
  });

  const [editFormData, setEditFormData] = useState({
    id: '',
    email: '',
    username: '',
    full_name: '',
    role: 'user',
  });
  const requestRef = useRef<{ id: number }>({ id: 0 });

  useEffect(() => {
    if (selfOnly && currentUser) {
      handleEditClick(currentUser.user_metadata || currentUser);
      setLoading(false);
    } else {
      fetchUsers();
    }
  }, [selfOnly, currentUser?.id]);

  async function fetchUsers() {
    const id = requestRef.current.id + 1;
    requestRef.current = { id };
    setLoading(true);
    try {
      const payload = await fetchAdminApi('/admin-users');
      if (requestRef.current.id !== id) return;
      setUsers(payload.data || []);
      setError(null);
    } catch (err: any) {
      if (requestRef.current.id !== id) return;
      setError(err.message || 'Erro ao carregar equipe.');
    } finally {
      if (requestRef.current.id === id) setLoading(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchAdminApi('/create-user', {
        method: 'POST',
        body: JSON.stringify({
          email: newUser.email,
          username: newUser.username,
          full_name: newUser.full_name,
          role: newUser.role,
        }),
      });
      await fetchUsers();
      setIsModalOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEditClick(user: Profile) {
    setEditFormData({
      id: user.id,
      email: user.email || '',
      username: user.username || '',
      full_name: user.full_name || '',
      role: user.role,
    });
    setIsEditModalOpen(true);
  }

  async function handleUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchAdminApi('/update-user', {
        method: 'POST',
        body: JSON.stringify({
          id: editFormData.id,
          email: editFormData.email,
          username: editFormData.username,
          full_name: editFormData.full_name,
          role: editFormData.role,
        }),
      });
      await fetchUsers();
      setIsEditModalOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    const s = (searchTerm || '').toLowerCase();
    return (u.full_name || '').toLowerCase().includes(s) || (u.email || '').toLowerCase().includes(s) || (u.username || '').toLowerCase().includes(s);
  });

  if (selfOnly) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-6 border-b border-slate-50">
            <h2 className="text-base font-bold text-slate-800 uppercase">Meu Perfil No D1</h2>
          </div>
          <form onSubmit={handleUpdateUser} className="p-6 space-y-4">
            <InputField label="Nome completo" value={editFormData.full_name} onChange={(v: string) => setEditFormData({ ...editFormData, full_name: v })} required />
            <InputField label="Email" type="email" value={editFormData.email} onChange={(v: string) => setEditFormData({ ...editFormData, email: v })} required />
            <InputField label="Username" value={editFormData.username} onChange={(v: string) => setEditFormData({ ...editFormData, username: v })} required />
            <button disabled={saving} className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 disabled:opacity-50 flex justify-center items-center gap-2">
               {saving ? <Loader2 className="animate-spin" /> : 'CONCLUIR ALTERAÇÕES'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between p-6 bg-white rounded-xl shadow-sm border border-slate-100">
        <div>
           <div className="flex items-center gap-2 mb-1">
              <Users className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Equipe de Moderação</h2>
           </div>
           <p className="text-xl font-bold text-slate-900">{users.length} Operadores Ativos</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white rounded-lg font-bold text-sm hover:bg-slate-800 transition-all">
           <Plus className="w-4 h-4" /> NOVO OPERADOR
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
         <div className="p-4 border-b border-slate-50 bg-slate-50/30">
            <div className="relative max-w-md">
               <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
               <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Pesquisar operadores..." className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-500 transition-all text-sm" />
            </div>
         </div>
         <table className="w-full text-left">
            <thead className="text-[10px] uppercase font-bold text-slate-400 tracking-widest bg-slate-50/50">
               <tr>
                  <th className="px-6 py-4">Operador</th>
                  <th className="px-6 py-4">Nível de Acesso</th>
                  <th className="px-6 py-4 text-right">Ações</th>
               </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
               {loading ? <tr><td colSpan={3} className="py-20 text-center text-slate-400"><Loader2 className="animate-spin mx-auto" /></td></tr> : 
                filteredUsers.map(u => (
                 <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                       <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">{u.full_name?.[0]?.toUpperCase()}</div>
                          <div>
                             <p className="font-bold text-slate-800 text-sm">{u.full_name}</p>
                             <p className="text-[11px] text-slate-500 font-medium">{u.email}</p>
                          </div>
                       </div>
                    </td>
                    <td className="px-6 py-4">
                       <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${u.role === 'admin' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'}`}>{u.role}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                       <button onClick={() => handleEditClick(u)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-all"><Edit2 className="w-4 h-4" /></button>
                    </td>
                 </tr>
               ))}
            </tbody>
         </table>
      </div>

      <AnimatePresence>
        {(isModalOpen || isEditModalOpen) && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
             <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                   <h3 className="font-bold text-slate-800 uppercase tracking-widest text-sm">{isEditModalOpen ? 'Editar Operador' : 'Novo Operador'}</h3>
                   <button onClick={() => { setIsModalOpen(false); setIsEditModalOpen(false); }} className="text-slate-400 hover:text-slate-600"><X /></button>
                </div>
                <form onSubmit={isEditModalOpen ? handleUpdateUser : handleCreateUser} className="p-6 space-y-4">
                   <InputField label="Nome Completo" value={isEditModalOpen ? editFormData.full_name : newUser.full_name} onChange={(v: string) => isEditModalOpen ? setEditFormData({...editFormData, full_name: v}) : setNewUser({...newUser, full_name: v})} required />
                   <div className="grid grid-cols-2 gap-4">
                      <InputField label="Username" value={isEditModalOpen ? editFormData.username : newUser.username} onChange={(v: string) => isEditModalOpen ? setEditFormData({...editFormData, username: v}) : setNewUser({...newUser, username: v})} required />
                      <InputField label="Email" type="email" value={isEditModalOpen ? editFormData.email : newUser.email} onChange={(v: string) => isEditModalOpen ? setEditFormData({...editFormData, email: v}) : setNewUser({...newUser, email: v})} />
                   </div>
                   
                   <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nível de Acesso</label>
                      <select value={isEditModalOpen ? editFormData.role : newUser.role} onChange={e => isEditModalOpen ? setEditFormData({...editFormData, role: e.target.value as any}) : setNewUser({...newUser, role: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none">
                         <option value="user">Operador</option>
                         <option value="editor">Editor</option>
                         <option value="admin">Administrador</option>
                      </select>
                   </div>
                   <button type="submit" disabled={saving} className="w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 disabled:opacity-50 flex justify-center items-center gap-2 mt-4">
                      {saving ? <Loader2 className="animate-spin" /> : 'CONFIRMAR OPERAÇÃO'}
                   </button>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function InputField({ label, value, onChange, required, type = 'text' }: any) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{label}</label>
      <input required={required} type={type} value={value} onChange={e => onChange(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:border-blue-500 transition-all font-medium" />
    </div>
  );
}
