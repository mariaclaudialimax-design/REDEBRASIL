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
        <h3 className="text-xl font-bold text-gray-900">Comentários ({comments.length})</h3>
      </div>

      {/* Comment Form */}
      {user ? (
        <form onSubmit={handleSubmit} className="mb-10">
          <div className="relative">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="O que você achou dessa oferta?"
              className="w-full bg-gray-50 border-2 border-transparent focus:border-primary/30 focus:bg-white rounded-2xl p-4 min-h-[100px] outline-none transition-all text-sm"
            />
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className="absolute bottom-4 right-4 bg-primary hover:bg-primary-dark disabled:opacity-50 text-gray-900 p-2 rounded-xl transition-all shadow-lg shadow-yellow-100"
            >
              <Send size={18} />
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-10 p-6 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-center">
          <AlertCircle className="mx-auto text-gray-400 mb-2" size={24} />
          <p className="text-sm text-gray-500 font-medium">Faça login para participar da conversa.</p>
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
        ) : comments.length > 0 ? (
          comments.map((comment) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={comment.id}
              className="flex gap-4"
            >
              <div className="shrink-0">
                {comment.profiles?.avatar_url ? (
                  <img src={comment.profiles.avatar_url} className="w-10 h-10 rounded-full border border-gray-100" alt="Avatar" />
                ) : (
                  <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-gray-400">
                    <User size={20} />
                  </div>
                )}
              </div>
              <div className="flex-grow">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-bold text-sm text-gray-900">
                    {comment.profiles?.full_name || 'Usuário'}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tighter">
                    {new Date(comment.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
                <p className="text-sm text-gray-600 leading-relaxed bg-gray-50 p-4 rounded-2xl rounded-tl-none">
                  {comment.content}
                </p>
              </div>
            </motion.div>
          ))
        ) : (
          <div className="text-center py-10">
            <p className="text-sm text-gray-400 italic">Nenhum comentário ainda. Seja o primeiro!</p>
          </div>
        )}
      </div>
    </div>
  );
}
