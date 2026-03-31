import React from 'react';
import { 
  MessageCircle, TrendingUp, ShoppingBag
} from 'lucide-react';
import { trackWhatsAppClick } from '@/src/lib/tracking';
import { BannerRenderer } from './BannerRenderer';

export function Sidebar() {
  return (
    <aside className="hidden lg:flex flex-col gap-6 w-80 shrink-0">
      {/* WhatsApp Group Card */}
      <div className="bg-emerald-500 rounded-3xl p-6 text-white shadow-lg shadow-emerald-100 relative overflow-hidden group">
        <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform">
          <MessageCircle size={120} />
        </div>
        <h3 className="font-black text-xl mb-2 relative z-10">Ofertas no WhatsApp! 🔥</h3>
        <p className="text-sm text-emerald-50 mb-6 relative z-10 opacity-90">Receba as promos mais insanas direto no seu celular antes que acabem.</p>
        <a
          href="https://chat.whatsapp.com/HHPnQno4O251QjqNKf3Zsq?mode=gi_t"
          target="_blank"
          rel="noopener noreferrer"
          onClick={trackWhatsAppClick}
          className="block w-full bg-white text-emerald-600 py-3 rounded-2xl font-bold text-center hover:bg-emerald-50 transition-all relative z-10"
        >
          Entrar no Grupo
        </a>
      </div>

      {/* Featured Stores */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-6">
          <TrendingUp size={18} className="text-primary-dark" />
          <h3 className="font-bold text-gray-900 uppercase text-xs tracking-widest">Lojas em Destaque</h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {['Shopee', 'Amazon', 'Mercado Livre', 'Magalu', 'AliExpress', 'Samsung'].map((store) => (
            store === 'Shopee' ? (
              <a
                key={store}
                href="https://s.shopee.com.br/gLa1b3MT0"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 bg-slate-100/50 rounded-xl text-[10px] font-black text-gray-700 hover:bg-primary/20 hover:text-primary-dark transition-all border border-transparent hover:border-primary/30 text-center"
              >
                {store}
              </a>
            ) : store === 'Amazon' ? (
              <a
                key={store}
                href="https://amzn.to/4stGWex"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 bg-slate-100/50 rounded-xl text-[10px] font-black text-gray-700 hover:bg-primary/20 hover:text-primary-dark transition-all border border-transparent hover:border-primary/30 text-center"
              >
                {store}
              </a>
            ) : (
              <button
                key={store}
                className="px-3 py-2 bg-gray-50 rounded-xl text-[10px] font-bold text-gray-600 hover:bg-primary/10 hover:text-primary-dark transition-all border border-transparent hover:border-primary/20"
              >
                {store}
              </button>
            )
          ))}
        </div>
      </div>

      {/* Stats/Community */}
      <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-8 h-8 bg-yellow-50 rounded-lg flex items-center justify-center">
            <ShoppingBag size={16} className="text-[#FFC107]" />
          </div>
          <h3 className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">Comunidade</h3>
        </div>
        <div className="space-y-5">
          <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-transparent hover:border-yellow-100 transition-colors">
            <span className="text-xs font-bold text-slate-500">Ofertas hoje</span>
            <span className="font-black text-sm text-[#FFC107]">+124</span>
          </div>
          <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-transparent hover:border-yellow-100 transition-colors">
            <span className="text-xs font-bold text-slate-500">Membros</span>
            <span className="font-black text-sm text-[#FFC107]">2.4K</span>
          </div>
        </div>
      </div>

      {/* Sidebar Banners */}
      <div className="space-y-4">
        <BannerRenderer position="sidebar" className="aspect-square rounded-[2rem]" index={0} />
        <BannerRenderer position="sidebar" className="aspect-video rounded-3xl" index={1} />
      </div>

    </aside>
  );
}
