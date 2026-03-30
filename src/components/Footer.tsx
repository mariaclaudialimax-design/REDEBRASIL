import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Instagram,
  Facebook,
  Twitter,
  ShieldCheck,
  Mail,
  MapPin,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { SITE_INFO, formatAddress } from '@/src/lib/site';

export function Footer() {
  const address = formatAddress();

  return (
    <footer className="bg-white text-slate-600 pt-20 pb-10 px-6 border-t border-gray-100 font-inter">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12 mb-16">
          <div className="space-y-6">
            <Link to="/" className="flex items-center gap-3 group">
              <div className="w-10 h-10 bg-[#FFC107] rounded-xl flex items-center justify-center shadow-lg shadow-yellow-500/10 transition-transform">
                <ShoppingBag className="text-white" size={20} strokeWidth={2.5} />
              </div>
              <div className="flex flex-col justify-center pt-0.5">
                <span className="text-lg font-black text-slate-800 tracking-tight uppercase leading-none">Rede Brasil</span>
                <span className="text-[10px] font-bold text-slate-400 tracking-[0.45em] uppercase mt-1 leading-none ml-0.5">Ofertas</span>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <a href="#" className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center hover:bg-[#FFC107] hover:text-white transition-all shadow-sm">
                <Instagram size={18} />
              </a>
              <a href="#" className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center hover:bg-[#FFC107] hover:text-white transition-all shadow-sm">
                <Facebook size={18} />
              </a>
              <a href="#" className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center hover:bg-[#FFC107] hover:text-white transition-all shadow-sm">
                <Twitter size={18} />
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-6">Contato</h4>
            <ul className="space-y-4 text-sm font-bold text-slate-500">
              {SITE_INFO.supportEmail ? (
                <li>
                  <a href={`mailto:${SITE_INFO.supportEmail}`} className="hover:text-[#FFC107] transition-colors flex items-center gap-2">
                    <Mail size={14} />
                    {SITE_INFO.supportEmail}
                  </a>
                </li>
              ) : null}
              {SITE_INFO.supportPhone ? (
                <li>
                  <a href={`tel:${SITE_INFO.supportPhone.replace(/\D/g, '')}`} className="hover:text-[#FFC107] transition-colors flex items-center gap-2">
                    <Phone size={14} />
                    {SITE_INFO.supportPhone}
                  </a>
                </li>
              ) : null}
              {address ? (
                <li className="flex items-start gap-2">
                  <MapPin size={14} className="mt-0.5 shrink-0" />
                  <span>{address}</span>
                </li>
              ) : null}
              {SITE_INFO.cnpj ? (
                <li className="flex items-center gap-2">
                  <ShieldCheck size={14} />
                  <span>{SITE_INFO.cnpj}</span>
                </li>
              ) : null}
              <li>
                <Link to="/contato" className="hover:text-[#FFC107] transition-colors flex items-center gap-2">
                  <MessageCircle size={14} />
                  Fale conosco
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-6">Navegação</h4>
            <ul className="space-y-4 text-sm font-bold text-slate-500">
              <li><Link to="/" className="hover:text-[#FFC107] transition-colors flex items-center gap-2">Início</Link></li>
              <li><Link to="/cupons" className="hover:text-[#FFC107] transition-colors flex items-center gap-2">Cupons de Desconto</Link></li>
              <li><Link to="/whatsapp" className="hover:text-[#FFC107] transition-colors flex items-center gap-2 text-emerald-500">Grupo VIP WhatsApp</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-6">Transparência</h4>
            <ul className="space-y-4 text-sm font-bold text-slate-500">
              <li><Link to="/termos-de-uso" className="hover:text-[#FFC107] transition-colors">Termos de Uso</Link></li>
              <li><Link to="/politica-de-privacidade" className="hover:text-[#FFC107] transition-colors">Política de Privacidade</Link></li>
              <li><Link to="/aviso-legal" className="hover:text-[#FFC107] transition-colors">Aviso de Afiliados</Link></li>
              <li><Link to="/contato" className="hover:text-[#FFC107] transition-colors">Contato Institucional</Link></li>
            </ul>
          </div>

          <div className="bg-white p-6 rounded-[28px] shadow-sm border border-gray-100 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-[#FFC107]">
              <ShieldCheck size={20} />
              <span className="text-sm font-black text-slate-800 uppercase tracking-tight">100% Seguro</span>
            </div>
            <p className="text-slate-400 text-[10px] font-medium leading-relaxed">
              O RedeBrasilOfertas é um site de curadoria.
              Não vendemos produtos diretamente. Ao clicar em um link, você será
              redirecionado para a loja parceira, onde a compra será finalizada com total segurança.
            </p>
          </div>
        </div>

        <div className="pt-8 border-t border-gray-200 flex flex-col md:flex-row justify-between items-center gap-4 text-slate-400 text-[10px] font-bold uppercase tracking-widest">
          <p>&copy; {new Date().getFullYear()} {SITE_INFO.legalName}. Todos os direitos reservados.</p>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 opacity-60"><ShieldCheck size={12} /> Portal Verificado</span>
            <span>Versão 2.4.0</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
