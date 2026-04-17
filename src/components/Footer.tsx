import { Link } from 'react-router-dom';
import {
  Instagram,
  Facebook,
  Twitter,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { SITE_INFO } from '@/src/lib/site';

export function Footer() {
  return (
    <footer className="bg-gray-50 text-gray-500 py-16 px-6 border-t border-gray-100">
      <div className="max-w-[1440px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          
          {/* BRAND SECTION */}
          <div className="md:col-span-4 space-y-6">
            <Link to="/" className="flex items-center">
              <span className="text-2xl font-black tracking-tighter text-gray-900">
                Rede<span className="text-blue-600">Brasil</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed max-w-sm font-medium text-gray-400">
              Sua comunidade de ofertas e cupons verificados. Encontramos os melhores preços para você economizar com segurança e facilidade todos os dias.
            </p>
            <div className="flex gap-3">
              <a href="#" className="w-10 h-10 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"><Instagram size={18} /></a>
              <a href="#" className="w-10 h-10 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"><Facebook size={18} /></a>
              <a href="#" className="w-10 h-10 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"><Twitter size={18} /></a>
              <a href="mailto:contato@redebrasil.com" className="w-10 h-10 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"><Mail size={18} /></a>
            </div>
          </div>

          {/* NAVIGATION LINKS */}
          <div className="md:col-span-5 grid grid-cols-2 gap-8">
            <div className="space-y-6">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-900">Institucional</h4>
              <nav className="flex flex-col gap-4 text-xs font-bold text-gray-400">
                <Link to="/sobre" className="hover:text-blue-600 transition-colors">Quem Somos</Link>
                <Link to="/contato" className="hover:text-blue-600 transition-colors">Fale Conosco</Link>
                <Link to="/termos-de-uso" className="hover:text-blue-600 transition-colors">Termos de Uso</Link>
                <Link to="/politica-de-privacidade" className="hover:text-blue-600 transition-colors">Privacidade</Link>
              </nav>
            </div>
            <div className="space-y-6">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-900">Explorar</h4>
              <nav className="flex flex-col gap-4 text-xs font-bold text-gray-400">
                <Link to="/cupons" className="hover:text-blue-600 transition-colors">Cupons de Desconto</Link>
                <Link to="/categoria/eletronicos" className="hover:text-blue-600 transition-colors">Eletrônicos</Link>
                <Link to="/categoria/casa" className="hover:text-blue-600 transition-colors">Casa e Cozinha</Link>
              </nav>
            </div>
          </div>

          {/* SECURITY SECTION */}
          <div className="md:col-span-3 space-y-6 md:text-right">
             <div className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-100 rounded-full shadow-sm">
                <ShieldCheck size={16} className="text-emerald-500" />
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-900">Ofertas Verificadas</span>
             </div>
             <p className="text-[10px] leading-relaxed font-bold text-gray-300">
               © {new Date().getFullYear()} {SITE_INFO.brandName}.<br/>
               Todos os direitos reservados.
             </p>
          </div>
        </div>

        {/* BOTTOM DISCLAIMER */}
        <div className="mt-16 pt-8 border-t border-gray-100 flex flex-col md:flex-row justify-between gap-6">
           <p className="text-[9px] font-medium text-gray-300 max-w-2xl leading-relaxed">
             IMPORTANTE: A REDE BRASIL É UM CANAL DE DIVULGAÇÃO DE OFERTAS. NÃO REALIZAMOS VENDAS DIRETAS OU COBRANÇAS. AO CLICAR EM UMA OFERTA, VOCÊ É REDIRECIONADO PARA A LOJA PARCEIRA. SEMPRE VERIFIQUE AS REGRAS E PREÇOS NO CARRINHO ANTES DE FINALIZAR SUA COMPRA.
           </p>
           <div className="flex items-center gap-2 opacity-30 hover:opacity-100 transition-opacity">
              <span className="text-[9px] font-black uppercase tracking-widest">SnyX Design Labs</span>
              <div className="w-1 h-1 bg-gray-400 rounded-full"></div>
              <span className="text-[9px] font-black uppercase tracking-widest">Modern Edition</span>
           </div>
        </div>
      </div>
    </footer>
  );
}
