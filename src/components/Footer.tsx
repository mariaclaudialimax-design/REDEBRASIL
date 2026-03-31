import { Link } from 'react-router-dom';
import {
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
import { trackWhatsAppClick } from '@/src/lib/tracking';

export function Footer() {
  const address = formatAddress();

  return (
    <footer className="bg-white text-slate-600 pt-14 pb-8 px-6 border-t border-[#e7e7e7]">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
          <div className="space-y-5">
            <Link to="/" className="flex items-center gap-3">
              <img src="/logo-mark.svg" alt="Rede Brasil Ofertas" className="w-10 h-10 rounded-md" />
              <div className="flex flex-col justify-center">
                <span className="brand-wordmark-title">
                  Rede<span className="brand-wordmark-emphasis">Brasil</span>
                </span>
                <span className="brand-wordmark-subtitle">Ofertas</span>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <a href="#" className="w-9 h-9 rounded-md bg-white border border-[#e1e1e1] flex items-center justify-center hover:bg-[#eff5ff] hover:text-[#2563EB] transition-all">
                <Instagram size={18} />
              </a>
              <a href="#" className="w-9 h-9 rounded-md bg-white border border-[#e1e1e1] flex items-center justify-center hover:bg-[#eff5ff] hover:text-[#2563EB] transition-all">
                <Facebook size={18} />
              </a>
              <a href="#" className="w-9 h-9 rounded-md bg-white border border-[#e1e1e1] flex items-center justify-center hover:bg-[#eff5ff] hover:text-[#2563EB] transition-all">
                <Twitter size={18} />
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-800 uppercase tracking-[0.12em] mb-5">Contato</h4>
            <ul className="space-y-3 text-sm font-medium text-slate-500">
              {SITE_INFO.supportEmail ? (
                <li>
                  <a href={`mailto:${SITE_INFO.supportEmail}`} className="hover:text-[#2563EB] transition-colors flex items-center gap-2">
                    <Mail size={14} />
                    {SITE_INFO.supportEmail}
                  </a>
                </li>
              ) : null}
              {SITE_INFO.supportPhone ? (
                <li>
                  <a href={`tel:${SITE_INFO.supportPhone.replace(/\D/g, '')}`} className="hover:text-[#2563EB] transition-colors flex items-center gap-2">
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
                <Link to="/contato" className="hover:text-[#2563EB] transition-colors flex items-center gap-2">
                  <MessageCircle size={14} />
                  Fale conosco
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-800 uppercase tracking-[0.12em] mb-5">Navegação</h4>
            <ul className="space-y-3 text-sm font-medium text-slate-500">
              <li><Link to="/" className="hover:text-[#2563EB] transition-colors">Início</Link></li>
              <li><Link to="/cupons" className="hover:text-[#2563EB] transition-colors">Cupons de desconto</Link></li>
              <li>
                <a
                  href="https://chat.whatsapp.com/HHPnQno4O251QjqNKf3Zsq?mode=gi_t"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsAppClick()}
                  className="hover:text-[#2563EB] transition-colors text-emerald-600"
                >
                  Grupo VIP WhatsApp
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-800 uppercase tracking-[0.12em] mb-5">Transparência</h4>
            <ul className="space-y-3 text-sm font-medium text-slate-500">
              <li><Link to="/termos-de-uso" className="hover:text-[#2563EB] transition-colors">Termos de uso</Link></li>
              <li><Link to="/politica-de-privacidade" className="hover:text-[#2563EB] transition-colors">Política de privacidade</Link></li>
              <li><Link to="/aviso-legal" className="hover:text-[#2563EB] transition-colors">Aviso de afiliados</Link></li>
              <li><Link to="/contato" className="hover:text-[#2563EB] transition-colors">Contato institucional</Link></li>
            </ul>
          </div>

          <div className="bg-[#f7f7f7] p-5 rounded-md border border-[#e1e1e1] flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#2563EB]">
              <ShieldCheck size={20} />
              <span className="text-sm font-semibold text-slate-800 uppercase tracking-tight">100% Seguro</span>
            </div>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              O RedeBrasilOfertas faz curadoria de ofertas. A compra acontece na loja parceira, com segurança da plataforma de destino.
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-[#e1e1e1] flex flex-col md:flex-row justify-between items-center gap-3 text-slate-400 text-[10px] font-semibold uppercase tracking-[0.12em]">
          <p>&copy; {new Date().getFullYear()} {SITE_INFO.legalName}. Todos os direitos reservados.</p>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 opacity-60"><ShieldCheck size={12} /> Portal verificado</span>
            <span>Versão 2.4.0</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
