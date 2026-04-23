import { Link } from 'react-router-dom';
import {
  Instagram,
  Facebook,
  Twitter,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { SITE_INFO } from '@/src/lib/site';

export function Footer() {
  return (
    <footer className="bg-slate-50 text-slate-500 py-20 px-6 border-t border-slate-100">
      <div className="max-w-[1280px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-16 items-start">
          
          {/* BRAND SECTION */}
          <div className="md:col-span-4 space-y-8">
            <Link to="/" className="flex items-center">
              <span className="text-2xl font-black tracking-tight text-slate-900 uppercase">
                REDE<span className="text-slate-400">BRASIL</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed max-w-xs font-medium text-slate-400">
              A maior comunidade de curadoria de ofertas do Brasil. Tecnologia, segurança e economia real todos os dias.
            </p>
            <div className="flex gap-4">
              <a href="#" className="text-slate-400 hover:text-slate-900 transition-colors"><Instagram size={20} /></a>
              <a href="#" className="text-slate-400 hover:text-slate-900 transition-colors"><Facebook size={20} /></a>
              <a href="#" className="text-slate-400 hover:text-slate-900 transition-colors"><Twitter size={20} /></a>
              <a href="mailto:contato@redebrasil.com" className="text-slate-400 hover:text-slate-900 transition-colors"><Mail size={20} /></a>
            </div>
          </div>

          {/* NAVIGATION LINKS */}
          <div className="md:col-span-5 grid grid-cols-2 gap-8">
            <div className="space-y-8">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-900">Institucional</h4>
              <nav className="flex flex-col gap-4 text-xs font-bold text-slate-400">
                <Link to="/contato" className="hover:text-slate-900 transition-colors">Fale Conosco</Link>
                <Link to="/termos-de-uso" className="hover:text-slate-900 transition-colors">Termos de Uso</Link>
                <Link to="/politica-de-privacidade" className="hover:text-slate-900 transition-colors">Privacidade</Link>
              </nav>
            </div>
            <div className="space-y-8">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-900">Navegação</h4>
              <nav className="flex flex-col gap-4 text-xs font-bold text-slate-400">
                <Link to="/cupons" className="hover:text-slate-900 transition-colors">Cupons</Link>
                <Link to="/categoria/eletronicos" className="hover:text-slate-900 transition-colors">Eletrônicos</Link>
                <Link to="/categoria/casa" className="hover:text-slate-900 transition-colors">Casa e Cozinha</Link>
              </nav>
            </div>
          </div>

          {/* SECURITY SECTION */}
          <div className="md:col-span-3 space-y-8 md:text-right">
             <div className="inline-flex items-center gap-2 text-slate-900">
                <ShieldCheck size={18} className="text-emerald-500" />
                <span className="text-[11px] font-bold uppercase tracking-widest">Ofertas Verificadas</span>
             </div>
             <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
               © {new Date().getFullYear()} {SITE_INFO.brandName}.
             </p>
          </div>
        </div>

        {/* BOTTOM DISCLAIMER */}
        <div className="mt-20 pt-10 border-t border-slate-200 flex flex-col md:flex-row justify-between gap-8">
           <p className="text-[9px] font-bold text-slate-400 max-w-2xl leading-relaxed uppercase tracking-wider">
             IMPORTANTE: A REDE BRASIL É UM CANAL DE DIVULGAÇÃO. NÃO REALIZAMOS VENDAS DIRETAS. SEMPRE VERIFIQUE AS REGRAS E PREÇOS NO CARRINHO DA LOJA PARCEIRA ANTES DE FINALIZAR.
           </p>
           <div className="flex items-center gap-2 text-[9px] font-bold text-slate-300 uppercase tracking-widest">
              <span>SnyX Design Labs</span>
              <div className="w-1 h-1 bg-slate-200 rounded-full"></div>
              <span>Professional Edition</span>
           </div>
        </div>
      </div>
    </footer>
  );
}
