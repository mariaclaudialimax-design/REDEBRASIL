
import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { TrendingUp, Zap, MousePointer2, ChevronRight } from 'lucide-react';
import { Product } from '@/src/types';

interface SectionProps {
    title: string;
    icon: React.ReactNode;
    products: Product[];
    loading?: boolean;
}

export function DynamicSection({ title, icon, products, loading }: SectionProps) {
    if (loading) return <SkeletonSection />;
    if (!products?.length) return null;

    return (
        <section className="py-10 overflow-hidden bg-[rgba(255,255,255,0.45)] backdrop-blur-md rounded-[40px] shadow-[0_15px_60px_rgba(0,0,0,0.03)] border border-white/60 mx-4 md:mx-8 mb-4">
            <div className="flex items-center justify-between px-6 md:px-10 mb-8">
                <div className="flex flex-col">
                    <h2 className="text-[15px] font-black text-slate-800 uppercase tracking-[0.22em] flex items-center gap-2.5">
                        {icon}
                        {title === "Provado que vende" ? "Recordistas de Economia" : title}
                    </h2>
                    <div className="h-0.5 w-10 bg-blue-600 mt-2 rounded-full" />
                </div>
                <button className="h-9 px-4 rounded-xl bg-white border border-slate-100 text-[10px] font-black text-slate-400 uppercase flex items-center gap-1.5 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-sm">
                    Ver tudo <ChevronRight size={13} />
                </button>
            </div>
            
            <div className="flex gap-4 overflow-x-auto px-6 md:px-10 pb-4 scrollbar-hide snap-x">
                {products.map((p, i) => (
                    <motion.div
                        key={`${p.id}-${i}`}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.05 }}
                        className="snap-start min-w-[200px] max-w-[200px] h-full bg-white rounded-[32px] border border-slate-100/60 shadow-[0_10px_40px_rgba(0,0,0,0.03)] overflow-hidden group hover:shadow-[0_25px_60px_rgba(0,0,0,0.1)] transition-all duration-500"
                    >
                        <Link to={`/${p.slug || p.id}`} className="flex flex-col h-full">
                            <div className="relative aspect-square bg-[linear-gradient(135deg,#fff_0%,#f8fafc_100%)] p-4">
                                <img 
                                    src={p.image_url} 
                                    alt={p.name} 
                                    className="w-full h-full object-contain mix-blend-multiply group-hover:scale-110 transition-transform duration-700"
                                    loading="lazy"
                                />
                                {p.old_price > p.price && (
                                    <div className="absolute top-3 left-3 bg-rose-500 text-[10px] font-black text-white px-2 py-0.5 rounded-full shadow-lg">
                                        -{Math.round(((p.old_price - p.price) / p.old_price) * 100)}%
                                    </div>
                                )}
                            </div>
                            <div className="p-4 flex flex-col flex-grow">
                                <div className="flex items-center gap-1.5 mb-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate">{p.platform}</span>
                                </div>
                                <h3 className="text-[12px] font-bold text-slate-800 line-clamp-3 min-h-[45px] leading-[1.4] mb-3 group-hover:text-blue-600 transition-colors">
                                    {p.name}
                                </h3>
                                <div className="mt-auto flex items-center justify-between">
                                    <div className="flex flex-col">
                                        {p.old_price > p.price && (
                                            <span className="text-[10px] text-slate-400 line-through font-medium">R$ {p.old_price.toLocaleString('pt-BR')}</span>
                                        )}
                                        <span className="text-sm font-black text-blue-600 tracking-tight">R$ {p.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                    <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-sm">
                                        <ChevronRight size={14} />
                                    </div>
                                </div>
                            </div>
                        </Link>
                    </motion.div>
                ))}
            </div>
        </section>
    );
}

function SkeletonSection() {
    return (
        <div className="py-8 px-5 animate-pulse">
            <div className="h-4 w-40 bg-slate-100 rounded-full mb-6" />
            <div className="flex gap-5">
                {[1,2,3,4,5].map(i => (
                    <div key={i} className="min-w-[180px] h-[280px] bg-slate-50 rounded-[24px]" />
                ))}
            </div>
        </div>
    );
}
