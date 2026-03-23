import { Link } from 'react-router-dom';
import { ShoppingBag, Instagram, Facebook, Twitter } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-gray-900 text-white pt-20 pb-10 px-6">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          {/* Brand Column */}
          <div className="space-y-6">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
                <ShoppingBag className="text-gray-900" size={24} />
              </div>
              <span className="text-xl font-black tracking-tighter uppercase">
                REDEBRASIL<span className="text-primary-dark">OFERTAS</span>
              </span>
            </Link>
            <p className="text-gray-400 text-sm leading-relaxed">
              Sua curadoria diária das melhores ofertas da internet brasileira. 
              Economize tempo e dinheiro com produtos selecionados a dedo.
            </p>
            <div className="flex items-center gap-4">
              <a href="#" className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center hover:bg-primary hover:text-gray-900 transition-all">
                <Instagram size={20} />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center hover:bg-primary hover:text-gray-900 transition-all">
                <Facebook size={20} />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center hover:bg-primary hover:text-gray-900 transition-all">
                <Twitter size={20} />
              </a>
            </div>
          </div>

          {/* Navigation Column */}
          <div>
            <h4 className="text-lg font-bold mb-6">Navegação</h4>
            <ul className="space-y-4 text-sm text-gray-400">
              <li><Link to="/" className="hover:text-primary transition-colors">Início</Link></li>
              <li><Link to="/coupons" className="hover:text-primary transition-colors">Cupons Extra</Link></li>
            </ul>
          </div>

          {/* Legal Column */}
          <div>
            <h4 className="text-lg font-bold mb-6">Legal</h4>
            <ul className="space-y-4 text-sm text-gray-400">
              <li><Link to="/termos-de-uso" className="hover:text-primary transition-colors">Termos de Uso</Link></li>
              <li><Link to="/politica-de-privacidade" className="hover:text-primary transition-colors">Política de Privacidade</Link></li>
              <li><Link to="/aviso-legal" className="hover:text-primary transition-colors">Aviso Legal</Link></li>
            </ul>
          </div>

          {/* Disclaimer Column */}
          <div>
            <h4 className="text-lg font-bold mb-6">Importante</h4>
            <p className="text-gray-400 text-xs leading-relaxed">
              O RedeBrasilOfertas é um site de curadoria e divulgação de ofertas. 
              Não vendemos produtos diretamente. Ao clicar em um link, você será 
              redirecionado para a loja parceira, onde a compra será finalizada. 
              Não nos responsabilizamos pela entrega ou garantia dos produtos.
            </p>
          </div>
        </div>

        <div className="pt-8 border-t border-gray-800 flex flex-col md:flex-row justify-between items-center gap-4 text-gray-500 text-xs text-center">
          <p>&copy; {new Date().getFullYear()} RedeBrasilOfertas. Todos os direitos reservados.</p>
          <p>Feito com ❤️ para economizadores.</p>
        </div>
      </div>
    </footer>
  );
}
