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
    <footer className="bg-black text-white py-24 px-8 md:px-16 border-t border-white/5">
      <div className="max-w-[1280px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-16 items-start">
          
          {/* BRAND SECTION */}
          <div className="md:col-span-4 space-y-10">
            <Link to="/" className="flex items-center gap-4 group">
              <div className="w-12 h-12 bg-white text-black flex items-center justify-center font-black text-2xl">
                R
              </div>
              <div className="flex flex-col">
                <span className="text-[16px] font-black tracking-[0.4em] text-white uppercase leading-none">REDE BRASIL</span>
                <span className="text-[9px] font-bold tracking-[0.2em] text-slate-500 uppercase mt-1">Prestige Edition</span>
              </div>
            </Link>
            <p className="text-xs leading-relaxed max-w-xs font-bold text-slate-500 uppercase tracking-widest">
              A curadoria definitiva de ofertas de elite no Brasil. Qualidade acima de quantidade.
            </p>
            <div className="flex gap-6">
              <a href="#" className="text-slate-500 hover:text-white transition-colors"><Instagram size={20} /></a>
              <a href="#" className="text-slate-500 hover:text-white transition-colors"><Facebook size={20} /></a>
              <a href="#" className="text-slate-500 hover:text-white transition-colors"><Twitter size={20} /></a>
              <a href="mailto:contato@redebrasil.com" className="text-slate-500 hover:text-white transition-colors"><Mail size={20} /></a>
            </div>
          </div>

          {/* NAVIGATION LINKS */}
          <div className="md:col-span-5 grid grid-cols-2 gap-8">
            <div className="space-y-10">
              <h4 className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-700">Explorar</h4>
              <nav className="flex flex-col gap-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <Link to="/cupons" className="hover:text-white transition-colors">Cupons de Elite</Link>
                <Link to="/categoria/eletronicos" className="hover:text-white transition-colors">Tecnologia</Link>
                <Link to="/categoria/casa" className="hover:text-white transition-colors">Lifestyle</Link>
              </nav>
            </div>
            <div className="space-y-10">
              <h4 className="text-[10px] font-bold uppercase tracking-[0.4em] text-amber-700">Suporte</h4>
              <nav className="flex flex-col gap-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <Link to="/contato" className="hover:text-white transition-colors">Privacidade</Link>
                <Link to="/termos-de-uso" className="hover:text-white transition-colors">Termos</Link>
                <Link to="/politica-de-privacidade" className="hover:text-white transition-colors">Contato</Link>
              </nav>
            </div>
          </div>

          {/* SECURITY SECTION */}
          <div className="md:col-span-3 space-y-10 md:text-right">
             <div className="inline-flex items-center gap-3 text-white">
                <ShieldCheck size={20} className="text-amber-700" />
                <span className="text-[11px] font-black uppercase tracking-[0.2em]">100% Verificado</span>
             </div>
             <p className="text-[10px] font-bold text-slate-700 uppercase tracking-[0.2em]">
               © {new Date().getFullYear()} {SITE_INFO.brandName}.<br/>
               The Prestige Series.
             </p>
          </div>
        </div>

        {/* BOTTOM DISCLAIMER */}
        <div className="mt-24 pt-12 border-t border-white/5 flex flex-col md:flex-row justify-between gap-12">
           <p className="text-[9px] font-bold text-slate-600 max-w-2xl leading-relaxed uppercase tracking-[0.2em]">
             AVISO: REDE BRASIL É UMA PLATAFORMA DE CURADORIA. NÃO COMERCIALIZAMOS PRODUTOS DIRETAMENTE. TODAS AS TRANSAÇÕES SÃO REALIZADAS EM AMBIENTES SEGUROS DE NOSSOS PARCEIROS DE ELITE.
           </p>
           <div className="flex items-center gap-2 text-[9px] font-black text-slate-800 uppercase tracking-[0.4em]">
              <span>SNYX DESIGN LABS</span>
           </div>
        </div>
      </div>
    </footer>
  );
}
