import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Profile } from '@/src/types';
import { 
  Users, Edit2, Shield, 
  Search, Loader2, User, Mail, 
  Plus, X, Save, Lock, Clock,
  MoreHorizontal, Trash2, Eye,
  Calendar, AtSign, AtSign as UsernameIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function UsersTab({ currentUser, selfOnly }: { currentUser?: any, selfOnly?: boolean }) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [newUser, setNewUser] = useState({
    email: '',
    username: '',
    password: '',
    full_name: '',
    role: 'user'
  });

  const [editFormData, setEditFormData] = useState({
    id: '',
    email: '',
    username: '',
    password: '', // Opt-in password change
    full_name: '',
    role: 'user'
  });

  useEffect(() => {
    if (selfOnly && currentUser) {
      handleEditClick(currentUser.user_metadata || currentUser);
      setLoading(false);
    } else {
      fetchUsers();
    }
  }, [selfOnly, currentUser]);

  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      // Logic for username as practical ID: if no email provided but username yes, auto-generate email
      const formattedNewUser = { ...newUser };
      if (!newUser.email && newUser.username) {
        formattedNewUser.email = `${newUser.username.toLowerCase()}@redebrasil.internal`;
      }

      const response = await fetch('/api/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formattedNewUser)
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Erro ao criar operador.');

      await fetchUsers();
      setIsModalOpen(false);
      setNewUser({ email: '', username: '', password: '', full_name: '', role: 'user' });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (user: Profile) => {
    setEditFormData({
      id: user.id,
      email: user.email || '',
      username: user.username || '',
      password: '', // Keep empty unless admin wants to reset it
      full_name: user.full_name || '',
      role: user.role
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const response = await fetch('/api/update-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editFormData)
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Erro ao atualizar operador.');

      await fetchUsers();
      setIsEditModalOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = users.filter(u => {
    const s = (searchTerm || '').toLowerCase();
    const name = (u.full_name || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    const username = (u.username || '').toLowerCase();
    return name.includes(s) || email.includes(s) || username.includes(s);
  });

  if (selfOnly) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-white rounded-md border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-slate-900 p-8 text-white relative">
             <h2 className="text-xl font-bold uppercase">Meu Perfil</h2>
             <p className="text-[10px] text-white/40 font-bold uppercase mt-1">Gerenciar Dados Pessoais</p>
          </div>
          <form onSubmit={handleUpdateUser} className="p-8 space-y-4">
             <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">ID Usuário</label>
                <div className="bg-slate-50 border border-gray-100 rounded-md py-2 px-4 text-[9px] font-mono text-slate-300 truncate">{editFormData.id}</div>
             </div>

             <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Nome Completo</label>
                <input required type="text" value={editFormData.full_name} onChange={(e) => setEditFormData({...editFormData, full_name: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                   <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Username</label>
                   <input required type="text" value={editFormData.username} onChange={(e) => setEditFormData({...editFormData, username: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div className="space-y-2">
                   <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">E-mail</label>
                   <input required type="email" value={editFormData.email} onChange={(e) => setEditFormData({...editFormData, email: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
             </div>

             <div className="space-y-2 pt-2 border-t border-gray-50">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-orange-500 block ml-1">Alterar Senha (Opcional)</label>
                <input type="password" value={editFormData.password} onChange={(e) => setEditFormData({...editFormData, password: e.target.value})} className="w-full bg-orange-50/30 border border-orange-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-orange-200" placeholder="•••••••• (deixe vazio se não mudar)" />
             </div>

             {error && <div className="bg-red-50 text-red-500 p-4 rounded-md text-xs font-bold border border-red-100">{error}</div>}

             <button disabled={saving} className="w-full bg-slate-900 text-white py-4 rounded-md font-bold text-xs uppercase tracking-[0.2em] shadow-sm hover:bg-slate-800 transition-all flex items-center justify-center gap-2">
                {saving ? <Loader2 className="animate-spin" size={18} /> : <span>Salvar Alterações</span>}
             </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Dark Premium Style - Unified */}
      <div className="bg-gray-900 p-8 rounded-3xl border border-white/5 relative overflow-hidden shadow-2xl mb-8">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-primary/20 rounded-lg text-primary">
                <Users size={20} />
              </div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Time de Operação</h2>
            </div>
            <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-primary leading-none">{users.length}</span>
                <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest leading-none">Colaboradores Ativos</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
              <input 
                type="text" 
                placeholder="Buscar por @username ou e-mail..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-4 bg-white/5 border border-white/10 rounded-2xl text-white text-xs font-bold outline-none focus:border-primary/50 transition-all placeholder:text-gray-600"
              />
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-primary text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
            >
              <Plus size={20} /> Novo Operador
            </button>
          </div>
        </div>
      </div>

      {/* Users List */}
      <div className="bg-white rounded-md border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200">
          <table className="w-full text-left min-w-[600px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-gray-100">
                 <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-slate-400 uppercase ">Operador / Identificação</th>
                 <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-slate-400 uppercase  text-center">Acesso</th>
                 <th className="px-4 md:px-8 py-5 text-[10px] font-bold text-slate-400 uppercase  text-right">Ação</th>
              </tr>
            </thead>
          <tbody className="divide-y divide-gray-50">
            {filteredUsers.map((user) => (
              <tr key={user.id} className="hover:bg-slate-50/50 transition-all group">
                <td className="px-4 md:px-8 py-5">
                   <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-slate-100 rounded-md border border-slate-200 flex items-center justify-center text-slate-400 overflow-hidden shrink-0">
                         {user.avatar_url ? <img src={user.avatar_url} className="w-full h-full object-cover" /> : <User size={20} />}
                      </div>
                      <div>
                         <div className="text-sm font-bold text-slate-900  flex items-center gap-2">
                           {user.full_name || 'Operador'}
                           {user.username && <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-400 font-bold lowercase">@{user.username}</span>}
                         </div>
                         <div className="text-xs text-slate-400 flex items-center gap-1.5 font-medium mt-0.5">
                            <Mail size={12} className="opacity-60" /> {user.email}
                         </div>
                      </div>
                   </div>
                </td>
                <td className="px-4 md:px-8 py-5 text-center">
                   <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-md border font-bold text-[9px] uppercase  ${
                      user.role === 'admin' ? 'bg-red-50 text-red-500 border-red-100' :
                      user.role === 'editor' ? 'bg-indigo-50 text-indigo-500 border-indigo-100' :
                      'bg-gray-50 text-gray-400 border-gray-100'
                   }`}>
                      <Shield size={10} /> {user.role === 'admin' ? 'ADMIN' : user.role === 'editor' ? 'EDITOR' : 'OPERADOR'}
                   </div>
                </td>
                <td className="px-4 md:px-8 py-5 text-right">
                   <button 
                      onClick={() => handleEditClick(user)}
                      className="p-3 bg-gray-50 text-slate-400 rounded-md hover:bg-slate-900 hover:text-white transition-all border border-gray-100 shadow-sm"
                   >
                      <Edit2 size={16} />
                   </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {loading && <div className="p-40 flex flex-col items-center justify-center gap-4"><Loader2 className="animate-spin text-primary" size={40} /></div>}
      </div>

      {/* MODAL CREATION */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative w-full max-w-md bg-white rounded-md shadow-sm overflow-hidden max-h-[90vh] overflow-y-auto">
              <div className="bg-slate-900 p-8 text-white relative">
                 <h2 className="text-xl font-bold  uppercase ">Novo Operador</h2>
                 <p className="text-[10px] text-white/40 font-bold uppercase  mt-1">Registro de Credenciais</p>
                 <button onClick={() => setIsModalOpen(false)} className="absolute top-8 right-8 text-white/40 hover:text-white"><X size={20} /></button>
              </div>

              <form onSubmit={handleCreateUser} className="p-8 space-y-4">
                 <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Nome Completo</label>
                    <input required type="text" value={newUser.full_name} onChange={(e) => setNewUser({...newUser, full_name: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                 </div>
                 
                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                       <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Login / Username</label>
                       <div className="relative">
                          <UsernameIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                          <input required type="text" value={newUser.username} onChange={(e) => setNewUser({...newUser, username: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 pl-10 pr-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" placeholder="ex: jsilva" />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">E-mail</label>
                       <input type="email" value={newUser.email} onChange={(e) => setNewUser({...newUser, email: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" placeholder="(opcional)" />
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Senha Provisória</label>
                    <input required type="password" value={newUser.password} onChange={(e) => setNewUser({...newUser, password: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                 </div>

                 <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Cargo</label>
                    <select value={newUser.role} onChange={(e) => setNewUser({...newUser, role: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold uppercase text-[10px]  outline-none">
                       <option value="user">Operador</option>
                       <option value="editor">Editor</option>
                       <option value="admin">Administrador</option>
                    </select>
                 </div>

                 {error && <div className="bg-red-50 text-red-500 p-4 rounded-md text-xs font-bold border border-red-100">{error}</div>}

                 <button disabled={saving} className="w-full bg-slate-900 text-white py-4 rounded-md font-bold text-xs uppercase tracking-[0.2em] shadow-sm hover:bg-slate-800 transition-all flex items-center justify-center gap-2">
                    {saving ? <Loader2 className="animate-spin" size={18} /> : <span>Confirmar Registro</span>}
                 </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL EDIT */}
      <AnimatePresence>
        {isEditModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsEditModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative w-full max-w-md bg-white rounded-md shadow-sm overflow-hidden max-h-[90vh] overflow-y-auto">
              <div className="bg-slate-900 p-8 text-white relative">
                 <h2 className="text-xl font-bold  uppercase ">Editar Perfil</h2>
                 <p className="text-[10px] text-white/40 font-bold uppercase  mt-1">Alterar Dados do Operador</p>
                 <button onClick={() => setIsEditModalOpen(false)} className="absolute top-8 right-8 text-white/40 hover:text-white"><X size={20} /></button>
              </div>

              <form onSubmit={handleUpdateUser} className="p-8 space-y-4">
                 <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">ID Usuário</label>
                    <div className="bg-slate-50 border border-gray-100 rounded-md py-2 px-4 text-[9px] font-mono text-slate-300 truncate">{editFormData.id}</div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Nome Completo</label>
                    <input required type="text" value={editFormData.full_name} onChange={(e) => setEditFormData({...editFormData, full_name: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                       <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Username</label>
                       <input required type="text" value={editFormData.username} onChange={(e) => setEditFormData({...editFormData, username: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">E-mail</label>
                       <input required type="email" value={editFormData.email} onChange={(e) => setEditFormData({...editFormData, email: e.target.value})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                    </div>
                 </div>

                 <div className="space-y-2 pt-2 border-t border-gray-50">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-orange-500 block ml-1">Resetar Senha (Opcional)</label>
                    <input type="password" value={editFormData.password} onChange={(e) => setEditFormData({...editFormData, password: e.target.value})} className="w-full bg-orange-50/30 border border-orange-100 rounded-md py-3 px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-orange-200" placeholder="•••••••• (deixe vazio se não mudar)" />
                 </div>

                 <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-slate-400 block ml-1">Cargo</label>
                    <select value={editFormData.role} onChange={(e) => setEditFormData({...editFormData, role: e.target.value as any})} className="w-full bg-gray-50 border border-gray-100 rounded-md py-3 px-4 font-bold uppercase text-[10px]  outline-none">
                       <option value="user">Operador</option>
                       <option value="editor">Editor</option>
                       <option value="admin">Administrador</option>
                    </select>
                 </div>

                 {error && <div className="bg-red-50 text-red-500 p-4 rounded-md text-xs font-bold border border-red-100">{error}</div>}

                 <button disabled={saving} className="w-full bg-slate-900 text-white py-4 rounded-md font-bold text-xs uppercase tracking-[0.2em] shadow-sm hover:bg-slate-800 transition-all flex items-center justify-center gap-2">
                    {saving ? <Loader2 className="animate-spin" size={18} /> : <span>Salvar Alterações</span>}
                 </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
