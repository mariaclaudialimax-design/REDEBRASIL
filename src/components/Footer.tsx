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
    <footer className="bg-white border-t border-gray-200 py-12 px-4">
      <div className="max-w-[1280px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          <div className="space-y-4">
            <Link to="/" className="text-xl font-black text-[#2563eb] tracking-tighter uppercase">
              REDE BRASIL
            </Link>
            <p className="text-sm text-gray-500 leading-relaxed">
              O melhor site de ofertas e cupons do Brasil. Economize em todas as suas compras online.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold text-gray-900 uppercase mb-4">Explorar</h4>
            <nav className="flex flex-col gap-2 text-sm text-gray-500">
              <Link to="/cupons" className="hover:text-blue-600">Cupons de Desconto</Link>
              <Link to="/" className="hover:text-blue-600">Todas as Ofertas</Link>
              <Link to="/contato" className="hover:text-blue-600">Contato</Link>
            </nav>
          </div>

          <div>
            <h4 className="text-sm font-bold text-gray-900 uppercase mb-4">Sobre</h4>
            <nav className="flex flex-col gap-2 text-sm text-gray-500">
              <Link to="/termos-de-uso" className="hover:text-blue-600">Termos de Uso</Link>
              <Link to="/politica-de-privacidade" className="hover:text-blue-600">Política de Privacidade</Link>
            </nav>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900 uppercase mb-4">Redes Sociais</h4>
            <div className="flex gap-4">
              <a href="#" className="text-gray-400 hover:text-blue-600"><Instagram size={20} /></a>
              <a href="#" className="text-gray-400 hover:text-blue-600"><Facebook size={20} /></a>
              <a href="#" className="text-gray-400 hover:text-blue-600"><Twitter size={20} /></a>
            </div>
            <div className="flex items-center gap-2 text-green-600 font-bold text-xs uppercase">
               <ShieldCheck size={18} />
               Site Seguro
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-gray-100 flex flex-col md:flex-row justify-between items-center gap-4">
           <p className="text-xs text-gray-400">
             © {new Date().getFullYear()} {SITE_INFO.brandName}. Todos os direitos reservados.
           </p>
           <div className="flex items-center gap-2 text-[10px] font-bold text-gray-300 uppercase">
              DESENVOLVIDO POR SNYX
           </div>
        </div>
      </div>
    </footer>
  );
}
