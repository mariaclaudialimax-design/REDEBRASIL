
import React, { useState, useEffect } from 'react';
import { auth } from '@/src/lib/auth';
import { MessageSquare, Send, User, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';

interface Comment {
  id: string;
  content: string;
  created_at: string;
  profiles: { full_name: string; avatar_url: string; };
}

export function Comments({ productId }: { productId: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    auth.getUser().then(({ data }) => setUser(data?.user));
    fetchComments();
  }, [productId]);

  async function fetchComments() {
    try {
      const res = await fetch(`/api/comments?product_id=${productId}`);
      const data = await res.json();
      if (res.ok) setComments(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !newComment.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, content: newComment.trim(), userId: user.id })
      });
      if (res.ok) { setNewComment(''); fetchComments(); }
    } catch (e) { console.error(e); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="mt-12 bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600"><MessageSquare size={20} /></div>
        <h3 className="text-xl font-black text-slate-900">Comentários {comments.length > 0 && <span className="text-slate-400 ml-1">({comments.length})</span>}</h3>
      </div>
      
      {user ? (
        <form onSubmit={handleSubmit} className="mb-10 space-y-3">
          <textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="O que você achou dessa oferta? Vale a pena?" className="w-full bg-slate-50 border-2 border-transparent focus:border-blue-100 focus:bg-white rounded-2xl p-5 min-h-[120px] outline-none transition-all text-sm font-bold" />
          <div className="flex justify-end">
            <button type="submit" disabled={submitting || !newComment.trim()} className="bg-[#0B1B4D] text-white py-3 px-8 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-black transition-all">
              {submitting ? 'Enviando...' : 'Enviar'} <Send size={16} />
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-10 p-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200 text-center"><AlertCircle className="mx-auto text-slate-300 mb-2" size={24} /><p className="text-xs font-black text-slate-400 uppercase tracking-widest">Faça login para comentar</p></div>
      )}

      <div className="space-y-6">
        {loading ? <div className="text-center text-slate-400 font-bold py-10">Carregando...</div> : comments.map((c) => (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key={c.id} className="flex gap-4">
            <div className="shrink-0">{c.profiles?.avatar_url ? <img src={c.profiles.avatar_url} className="w-10 h-10 rounded-full border border-slate-100 object-cover" alt="Avatar" /> : <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-400"><User size={20} /></div>}</div>
            <div className="flex-grow">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-black text-sm text-slate-900">{c.profiles?.full_name}</span>
                <span className="text-[10px] text-slate-300 font-black uppercase">• {new Date(c.created_at).toLocaleDateString('pt-BR')}</span>
              </div>
              <div className="text-sm text-slate-600 leading-relaxed bg-slate-50/50 p-4 rounded-2xl rounded-tl-none border border-slate-100">{c.content}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
