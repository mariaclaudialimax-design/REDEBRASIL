import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function TermsOfUse() {
  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Termos de Uso | RedeBrasilOfertas</title>
      </Helmet>
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto bg-white rounded-3xl shadow-sm border border-gray-100 p-8 md:p-12"
      >
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Termos de Uso</h1>
        
        <div className="prose prose-gray max-w-none space-y-6 text-gray-600">
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">1. Aceitação dos Termos</h2>
            <p>
              Ao acessar e usar o RedeBrasilOfertas, você concorda em cumprir e estar vinculado aos seguintes termos e condições de uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nosso site.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Natureza do Serviço</h2>
            <p>
              O RedeBrasilOfertas é um portal de curadoria de ofertas e promoções. Nós atuamos exclusivamente como <strong>intermediadores</strong>, selecionando e divulgando produtos de plataformas de terceiros (como Shopee, Amazon, Mercado Livre, entre outros).
            </p>
            <p>
              <strong>Não somos uma loja virtual.</strong> Não vendemos produtos diretamente, não processamos pagamentos, não somos responsáveis pelo estoque e não realizamos a entrega de mercadorias.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Responsabilidade sobre as Compras</h2>
            <p>
              Toda e qualquer transação comercial é realizada diretamente no site da loja parceira. O RedeBrasilOfertas não se responsabiliza por:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Atrasos na entrega ou extravios de produtos;</li>
              <li>Diferenças de preços entre o anunciado aqui e o valor final no site da loja (preços mudam rapidamente);</li>
              <li>Qualidade, garantia ou defeitos dos produtos adquiridos;</li>
              <li>Atendimento ao cliente ou suporte pós-venda das lojas parceiras.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Links de Afiliados</h2>
            <p>
              Divulgamos links de afiliados, o que significa que podemos receber uma pequena comissão caso você realize uma compra através de nossos links, sem que isso gere qualquer custo adicional para você. Isso nos ajuda a manter o serviço gratuito.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Alterações nos Termos</h2>
            <p>
              Reservamo-nos o direito de modificar estes termos a qualquer momento, sem aviso prévio. Recomendamos a consulta periódica desta página.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">6. Contato Institucional</h2>
            <p>
              Para dúvidas institucionais, atendimento ou assuntos comerciais, utilize os canais oficiais abaixo:
            </p>
            <ul className="mt-4 space-y-2">
              {SITE_INFO.supportEmail ? <li>Email: {SITE_INFO.supportEmail}</li> : null}
              {SITE_INFO.supportPhone ? <li>Telefone/WhatsApp: {SITE_INFO.supportPhone}</li> : null}
              {SITE_INFO.addressCityState ? <li>Localização: {SITE_INFO.addressCityState}</li> : null}
              {SITE_INFO.cnpj ? <li>CNPJ: {SITE_INFO.cnpj}</li> : null}
            </ul>
          </section>
        </div>
      </motion.div>
    </div>
  );
}
