import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { Profile } from '@/src/types';
import { Edit2, Loader2, Mail, Plus, Search, Shield, User, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const REQUEST_TIMEOUT_MS = 15000;

async function queryWithTimeout<T>(promise: Promise<T>, ms: number, message: string) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(message));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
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
    password: '',
    full_name: '',
    role: 'user',
  });

  const [editFormData, setEditFormData] = useState({
    id: '',
    email: '',
    username: '',
    password: '',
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
      const queryPromise = supabase
        .from('profiles')
        .select('*')
        .order('updated_at', { ascending: false });
      const response: any = await queryWithTimeout(
        queryPromise,
        REQUEST_TIMEOUT_MS,
        'A consulta da equipe demorou demais.',
      );

      if (requestRef.current.id !== id) return;
      const { data, error } = response;
      if (error) throw error;
      setUsers(data || []);
      setError(null);
    } catch (err: any) {
      if (requestRef.current.id !== id) return;
      const authError = String(err?.message || '').toLowerCase();
      if (authError.includes('jwt') || authError.includes('token') || authError.includes('auth')) {
        await supabase.auth.signOut().catch(() => null);
        window.location.href = '/admin';
        return;
      }
      console.error('Error fetching users:', err);
      setError(err instanceof Error ? err.message : 'Erro ao carregar equipe.');
      setUsers([]);
    } finally {
      if (requestRef.current.id === id) {
        setLoading(false);
      }
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const formatted = { ...newUser };
      if (!formatted.email && formatted.username) {
        formatted.email = `${formatted.username.toLowerCase()}@redebrasil.internal`;
      }

      const response = await fetch('/api/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formatted),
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
  }

  function handleEditClick(user: Profile) {
    setEditFormData({
      id: user.id,
      email: user.email || '',
      username: user.username || '',
      password: '',
      full_name: user.full_name || '',
      role: user.role,
    });
    setIsEditModalOpen(true);
  }

  async function handleUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const response = await fetch('/api/update-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editFormData),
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
  }

  const filteredUsers = users.filter((u) => {
    const s = (searchTerm || '').toLowerCase();
    return (u.full_name || '').toLowerCase().includes(s) || (u.email || '').toLowerCase().includes(s) || (u.username || '').toLowerCase().includes(s);
  });

  if (selfOnly) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="ui-card overflow-hidden">
          <div className="border-b border-[#efefef] px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Meu perfil</h2>
            <p className="text-[11px] text-slate-500">Gerenciar dados pessoais</p>
          </div>
          <form onSubmit={handleUpdateUser} className="p-5 space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">ID usuário</label>
              <div className="ui-card-muted px-3 py-2 text-[11px] text-slate-500 font-mono truncate">{editFormData.id}</div>
            </div>

            <InputField label="Nome completo" value={editFormData.full_name} onChange={(v) => setEditFormData({ ...editFormData, full_name: v })} required />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <InputField label="Username" value={editFormData.username} onChange={(v) => setEditFormData({ ...editFormData, username: v })} required />
              <InputField label="Email" type="email" value={editFormData.email} onChange={(v) => setEditFormData({ ...editFormData, email: v })} required />
            </div>
            <InputField label="Senha (opcional)" type="password" value={editFormData.password} onChange={(v) => setEditFormData({ ...editFormData, password: v })} />

            {error && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</div>}

            <button disabled={saving} className="ui-btn-primary w-full px-4 py-2.5 text-sm hover:bg-slate-800">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar alterações'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
            <Users size={12} />
            Equipe
          </div>
          <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">
            Operadores ativos: {users.length}
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          <div className="relative w-full sm:w-80">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, email ou username..."
              className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] pl-9 pr-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            />
          </div>
          <button onClick={() => setIsModalOpen(true)} className="ui-btn-primary px-4 py-2.5 text-sm hover:bg-slate-800">
            <Plus size={16} /> Novo operador
          </button>
        </div>
      </div>

      <div className="ui-card overflow-hidden">
        {error && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button onClick={fetchUsers} className="ui-btn-secondary px-2 py-1 text-[11px]">
              Recarregar
            </button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-[#efefef] bg-[#fafafa]">
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Operador</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-center">Acesso</th>
                <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-[#fafafa]">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-md border border-[#e7e7e7] bg-[#f3f3f3] flex items-center justify-center text-slate-500 overflow-hidden">
                        {user.avatar_url ? <img src={user.avatar_url} className="h-full w-full object-cover" /> : <User size={16} />}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {user.full_name || 'Operador'}
                          {user.username && <span className="ml-2 rounded-md bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] text-slate-500">@{user.username}</span>}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                          <Mail size={12} /> {user.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold uppercase ${
                        user.role === 'admin'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : user.role === 'editor'
                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                          : 'border-[#e7e7e7] bg-[#f3f3f3] text-slate-600'
                      }`}
                    >
                      <Shield size={10} />
                      {user.role}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => handleEditClick(user)}
                      className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]"
                    >
                      <Edit2 size={14} className="mx-auto" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={28} /></div>}
      </div>

      <UserModal
        open={isModalOpen}
        title="Novo operador"
        subtitle="Registro de credenciais"
        saving={saving}
        error={error}
        onClose={() => setIsModalOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-3">
          <InputField label="Nome completo" value={newUser.full_name} onChange={(v) => setNewUser({ ...newUser, full_name: v })} required />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Username" value={newUser.username} onChange={(v) => setNewUser({ ...newUser, username: v })} required />
            <InputField label="Email" type="email" value={newUser.email} onChange={(v) => setNewUser({ ...newUser, email: v })} />
          </div>
          <InputField label="Senha provisória" type="password" value={newUser.password} onChange={(v) => setNewUser({ ...newUser, password: v })} required />

          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Cargo</label>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            >
              <option value="user">Operador</option>
              <option value="editor">Editor</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          {error && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</div>}
          <button disabled={saving} className="ui-btn-primary w-full px-4 py-2.5 text-sm hover:bg-slate-800">
            {saving ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar registro'}
          </button>
        </form>
      </UserModal>

      <UserModal
        open={isEditModalOpen}
        title="Editar operador"
        subtitle="Atualização de perfil"
        saving={saving}
        error={error}
        onClose={() => setIsEditModalOpen(false)}
      >
        <form onSubmit={handleUpdateUser} className="space-y-3">
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">ID usuário</label>
            <div className="ui-card-muted px-3 py-2 text-[11px] text-slate-500 font-mono truncate">{editFormData.id}</div>
          </div>
          <InputField label="Nome completo" value={editFormData.full_name} onChange={(v) => setEditFormData({ ...editFormData, full_name: v })} required />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Username" value={editFormData.username} onChange={(v) => setEditFormData({ ...editFormData, username: v })} required />
            <InputField label="Email" type="email" value={editFormData.email} onChange={(v) => setEditFormData({ ...editFormData, email: v })} required />
          </div>
          <InputField label="Nova senha (opcional)" type="password" value={editFormData.password} onChange={(v) => setEditFormData({ ...editFormData, password: v })} />

          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Cargo</label>
            <select
              value={editFormData.role}
              onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value as any })}
              className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
            >
              <option value="user">Operador</option>
              <option value="editor">Editor</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          {error && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</div>}
          <button disabled={saving} className="ui-btn-primary w-full px-4 py-2.5 text-sm hover:bg-slate-800">
            {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar alterações'}
          </button>
        </form>
      </UserModal>
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  required,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</label>
      <input
        required={required}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-[#e1e1e1] bg-[#f7f7f7] px-3 text-sm outline-none focus:border-[#d0d0d0] focus:bg-white"
      />
    </div>
  );
}

function UserModal({
  open,
  title,
  subtitle,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  saving: boolean;
  error: string | null;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/35"
          />
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            className="relative w-full max-w-md ui-card overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#efefef] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                <p className="text-[11px] text-slate-500">{subtitle}</p>
              </div>
              <button onClick={onClose} className="h-8 w-8 rounded-md border border-[#e7e7e7] text-slate-500 hover:bg-[#f5f5f5]">
                <X size={14} className="mx-auto" />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
