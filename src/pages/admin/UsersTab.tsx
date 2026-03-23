import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Profile } from '@/src/types';
import { 
  Users, Edit2, Shield, 
  Search, Loader2, User, Mail, 
  Plus, X, Save, Lock, Clock,
  MoreHorizontal, Trash2, Eye
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function UsersTab() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    full_name: '',
    role: 'user'
  });

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('id', userId);

      if (error) throw error;
      await fetchUsers();
      setEditingUser(null);
    } catch (err) {
      console.error('Error updating role:', err);
    }
  };

  const filteredUsers = users.filter(u => 
    u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (u as any).email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Stat Row Professional */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="bg-slate-900 flex-grow p-6 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden flex items-center justify-between">
           <div className="relative z-10">
              <h3 className="text-white font-black italic tracking-tighter text-lg uppercase">Gestão da Central de Operação</h3>
              <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest leading-none mt-1">Controle de Privilégios e Auditoria de Logins</p>
           </div>
           <div className="relative z-10 text-right">
              <div className="text-3xl font-black text-primary italic leading-none">{users.length}</div>
              <div className="text-[9px] font-black text-white/20 uppercase">Membros Ativos</div>
           </div>
           {/* Decoration SVG */}
           <div className="absolute right-0 top-0 opacity-5 -translate-y-1/2 translate-x-1/2">
              <Users size={200} />
           </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 rounded-3xl border border-gray-100 shadow-sm">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Filtrar por nome ou e-mail corporativo..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-2.5 bg-gray-50 border border-transparent rounded-2xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all font-medium"
          />
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-primary text-gray-900 px-8 py-3 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] flex items-center gap-2 hover:bg-black hover:text-white transition-all shadow-xl shadow-yellow-100"
        >
          <Plus size={18} /> Novo Operador
        </button>
      </div>

      {/* Team Table Enterprise Style */}
      <div className="bg-white rounded-[2.5rem] border border-gray-100 overflow-hidden shadow-2xl relative">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-50/50 border-b border-gray-100">
               <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Identificação / E-mail</th>
               <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Permissões</th>
               <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Data Ingresso</th>
               <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filteredUsers.map((user) => (
              <tr key={user.id} className="hover:bg-slate-50/50 transition-all group">
                <td className="px-8 py-5">
                   <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-slate-100 rounded-2xl border border-slate-200 flex items-center justify-center text-slate-400 overflow-hidden shrink-0">
                         {user.avatar_url ? <img src={user.avatar_url} className="w-full h-full object-cover" /> : <User size={20} />}
                      </div>
                      <div>
                         <div className="text-sm font-black text-slate-900 tracking-tight">{user.full_name || 'Operador Pendente'}</div>
                         <div className="text-xs text-slate-400 flex items-center gap-1.5 font-medium leading-tight mt-0.5">
                            <Mail size={12} className="opacity-60" /> {(user as any).email || 'root@redebrasil.com'}
                         </div>
                      </div>
                   </div>
                </td>
                <td className="px-8 py-5 text-center">
                   {editingUser?.id === user.id ? (
                      <select 
                        defaultValue={user.role}
                        onChange={(e) => handleUpdateRole(user.id, e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-black uppercase outline-none focus:ring-2 focus:ring-primary/20"
                      >
                         <option value="user">Visualizador</option>
                         <option value="editor">Editor Master</option>
                         <option value="admin">Administrador</option>
                      </select>
                   ) : (
                      <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-xl border font-black text-[9px] uppercase tracking-widest ${
                         user.role === 'admin' ? 'bg-red-50 text-red-500 border-red-100' :
                         user.role === 'editor' ? 'bg-indigo-50 text-indigo-500 border-indigo-100' :
                         'bg-gray-50 text-gray-400 border-gray-100'
                      }`}>
                         <Shield size={10} /> {user.role === 'admin' ? 'FULL ACCESS' : user.role === 'editor' ? 'EDITOR' : 'OPERATOR'}
                      </div>
                   )}
                </td>
                <td className="px-8 py-5 text-center">
                   <div className="inline-flex flex-col items-center">
                      <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                         <Calendar size={12} className="text-slate-300" />
                         {new Date(user.created_at).toLocaleDateString()}
                      </div>
                      <div className="text-[9px] font-bold text-slate-300 uppercase tracking-widest mt-1">Ingresso no Sistema</div>
                   </div>
                </td>
                <td className="px-8 py-5 text-right">
                   <div className="flex items-center justify-end gap-2">
                      <button 
                         onClick={() => setEditingUser(editingUser?.id === user.id ? null : user)}
                         className="p-3 bg-gray-50 text-slate-400 rounded-xl hover:bg-slate-900 hover:text-white transition-all border border-gray-100 shadow-sm"
                      >
                         <Edit2 size={16} />
                      </button>
                      <button className="p-3 bg-gray-50 text-slate-400 rounded-xl hover:bg-red-500 hover:text-white transition-all border border-gray-100 shadow-sm">
                         <Trash2 size={16} />
                      </button>
                   </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <div className="p-40 flex flex-col items-center justify-center gap-4"><Loader2 className="animate-spin text-primary" size={40} /></div>}
      </div>
    </div>
  );
}
