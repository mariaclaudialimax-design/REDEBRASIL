import React from 'react';
import { Link } from 'react-router-dom';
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
        <section className="py-8 bg-white border border-gray-100 rounded-xl shadow-sm mx-4 mb-8">
            <div className="flex items-center justify-between px-6 mb-6">
                <div className="flex items-center gap-2">
                    <div className="text-blue-600">{icon}</div>
                    <h2 className="text-lg font-bold text-gray-900 uppercase">
                        {title}
                    </h2>
                </div>
                <button className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
                    Ver tudo <ChevronRight size={14} />
                </button>
            </div>
            
            <div className="flex gap-4 overflow-x-auto px-6 pb-4 no-scrollbar snap-x">
                {products.map((p, i) => (
                    <div
                        key={`${p.id}-${i}`}
                        className="snap-start min-w-[180px] max-w-[180px] bg-white rounded-lg border border-gray-100 overflow-hidden hover:border-blue-300 transition-all"
                    >
                        <Link to={`/${p.slug || p.id}`} className="flex flex-col h-full">
                            <div className="relative aspect-square p-3">
                                <img 
                                    src={p.image_url} 
                                    alt={p.name} 
                                    className="w-full h-full object-contain"
                                    loading="lazy"
                                />
                            </div>
                            <div className="p-3 space-y-2">
                                <h3 className="text-xs font-bold text-gray-800 line-clamp-2 leading-tight">
                                    {p.name}
                                </h3>
                                <div className="text-sm font-black text-blue-600">
                                    R$ {p.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                        </Link>
                    </div>
                ))}
            </div>
        </section>
    );
}

function SkeletonSection() {
    return (
        <div className="py-8 px-6 animate-pulse">
            <div className="h-4 w-40 bg-gray-100 rounded-full mb-6" />
            <div className="flex gap-4">
                {[1,2,3,4].map(i => (
                    <div key={i} className="min-w-[180px] h-[240px] bg-gray-50 rounded-lg" />
                ))}
            </div>
        </div>
    );
}
