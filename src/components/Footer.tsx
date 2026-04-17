import { Link } from 'react-router-dom';
import {
  Instagram,
  Facebook,
  Twitter,
  Mail,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { SITE_INFO } from '@/src/lib/site';
import { openWhatsappGroupDirect } from '@/src/lib/whatsappEntry';

export function Footer() {
  return (
    <footer className="bg-white text-slate-500 py-12 px-6 border-t border-slate-100">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 items-start">
        <div className="flex flex-col gap-4">
          <Link to="/" className="flex items-center">
            <span className="brand-wordmark-title !text-2xl">
              <span className="brand-wordmark-prefix">Rede</span><span className="brand-wordmark-emphasis">Brasil</span>
            </span>
          </Link>
          <p className="text-xs leading-relaxed max-w-xs">
            Curadoria profissional de ofertas e cupons. Economize com segurança nas maiores lojas do Brasil.
          </p>
          <div className="flex gap-4 pt-2">
            <a href="#" className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-colors"><Instagram size={16} /></a>
            <a href="#" className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-colors"><Facebook size={16} /></a>
            <a href="#" className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-colors"><Twitter size={16} /></a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8">
          <div className="flex flex-col gap-3">
            <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-900">Institucional</h4>
            <nav className="flex flex-col gap-2 text-sm">
              <Link to="/contato" className="hover:text-blue-600">Contato</Link>
              <Link to="/termos-de-uso" className="hover:text-blue-600">Termos</Link>
              <Link to="/politica-de-privacidade" className="hover:text-blue-600">Privacidade</Link>
            </nav>
          </div>
          <div className="flex flex-col gap-3">
            <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-900">Atalhos</h4>
            <nav className="flex flex-col gap-2 text-sm">
              <Link to="/cupons" className="hover:text-blue-600">Cupons</Link>
              <button onClick={() => openWhatsappGroupDirect()} className="text-left hover:text-blue-600 text-emerald-600 font-bold">Grupo VIP</button>
            </nav>
          </div>
        </div>

        <div className="flex flex-col gap-2 md:items-end md:text-right">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">© {new Date().getFullYear()} {SITE_INFO.brandName}</p>
          <p className="text-[9px] text-slate-300">Não vendemos produtos. Somos um portal de curadoria.</p>
        </div>
      </div>
    </footer>
  );
}
