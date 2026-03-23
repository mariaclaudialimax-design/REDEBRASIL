import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { MessageSquare, Send, User, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';

interface Comment {
  id: string;
  content: string;
  created_at: string;
  profiles: {
    full_name: string;
    avatar_url: string;
  };
}

interface CommentsProps {
  productId: string;
}

export function Comments({ productId }: CommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
    });

    fetchComments();

    const subscription = supabase
      .channel('comments_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments', filter: `product_id=eq.${productId}` }, () => {
        fetchComments();
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [productId]);

  async function fetchComments() {
    const { data, error } = await supabase
      .from('comments')
      .select(`
        id,
        content,
        created_at,
        profiles (
          full_name,
          avatar_url
        )
      `)
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setComments(data as any);
    }
    setLoading(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !newComment.trim()) return;

    setSubmitting(true);
    const { error } = await supabase
      .from('comments')
      .insert([
        {
          product_id: productId,
          user_id: user.id,
          content: newComment.trim()
        }
      ]);

    if (!error) {
      setNewComment('');
    }
    setSubmitting(false);
  }

  return (
    <div className="mt-12 bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-sm">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary-dark">
          <MessageSquare size={20} />
        </div>
        <h3 className="text-xl font-bold text-gray-900">Comentários {comments.length > 0 && `(${comments.length})`}</h3>
      </div>
      {/* Comment Form */}
      {user ? (
        <form onSubmit={handleSubmit} className="mb-10 space-y-3">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Sua opinião é importante: O que você achou dessa oferta? Vale a pena?"
            className="w-full bg-slate-50 border-2 border-transparent focus:border-primary/30 focus:bg-white rounded-2xl p-5 min-h-[120px] outline-none transition-all text-sm font-medium shadow-inner"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className="bg-primary hover:bg-primary-dark disabled:opacity-50 text-gray-900 py-3 px-8 rounded-xl transition-all shadow-xl shadow-yellow-100 font-black text-xs uppercase tracking-widest flex items-center gap-2 group"
            >
              Enviar <Send size={16} className="group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-10 p-6 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-center group hover:bg-white transition-all">
          <AlertCircle className="mx-auto text-gray-300 mb-2 group-hover:text-primary transition-colors" size={24} />
          <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">
            Faça login para participar da conversa
          </p>
        </div>
      )}

      {/* Comments List */}
      <div className="space-y-6">
        {loading ? (
          <div className="animate-pulse space-y-6">
            {[1, 2].map(i => (
              <div key={i} className="flex gap-4">
                <div className="w-10 h-10 bg-gray-200 rounded-full shrink-0" />
                <div className="flex-grow space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/4" />
                  <div className="h-12 bg-gray-200 rounded w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : comments.length > 0 && (
          comments.map((comment) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={comment.id}
              className="flex gap-4"
            >
              <div className="shrink-0">
                {comment.profiles?.avatar_url ? (
                  <img src={comment.profiles.avatar_url} className="w-10 h-10 rounded-full border border-gray-100 object-cover" alt="Avatar" />
                ) : (
                  <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 border border-slate-200">
                    <User size={20} />
                  </div>
                )}
              </div>
              <div className="flex-grow">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-bold text-sm text-gray-900 tracking-tight text-primary">
                    {comment.profiles?.full_name || 'Usuário RedeBrasil'}
                  </span>
                  <span className="text-[10px] text-gray-300 font-bold uppercase tracking-tighter">
                    • {new Date(comment.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
                <div className="text-sm text-gray-600 leading-relaxed bg-gray-50 p-4 rounded-2xl rounded-tl-none border border-gray-100/50">
                  {comment.content}
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
