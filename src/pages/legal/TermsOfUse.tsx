import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function TermsOfUse() {
  const url = `${window.location.origin}/termos-de-uso`;

  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Termos de Uso | RedeBrasilOfertas</title>
        <meta
          name="description"
          content="Leia os termos de uso da RedeBrasilOfertas e entenda como funciona nosso portal de afiliados."
        />
        <link rel="canonical" href={url} />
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
              Ao acessar e usar o RedeBrasilOfertas, você concorda com estes termos. Se não concordar com qualquer
              parte, não utilize o site.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Natureza do Serviço</h2>
            <p>
              O RedeBrasilOfertas é um portal de divulgação de promoções. Atuamos como intermediadores, divulgando
              ofertas de lojas parceiras.
            </p>
            <p>
              <strong>Não somos loja virtual.</strong> Não processamos pagamentos, não controlamos estoque e não
              realizamos entrega.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Compras e Responsabilidades</h2>
            <p>Toda compra é concluída no site da loja parceira. Não nos responsabilizamos por:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Atrasos, extravios ou problemas de entrega;</li>
              <li>Variações de preço entre publicação e checkout;</li>
              <li>Qualidade, garantia ou defeitos do produto;</li>
              <li>Atendimento e pós-venda da loja parceira.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Links de Afiliados</h2>
            <p>
              Podemos receber comissão quando uma compra é feita por nossos links, sem custo adicional para você.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Alterações</h2>
            <p>
              Estes termos podem ser atualizados sem aviso prévio. Recomendamos consulta periódica desta página.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">6. Contato Institucional</h2>
            <ul className="mt-4 space-y-2">
              {SITE_INFO.supportEmail ? <li>E-mail: {SITE_INFO.supportEmail}</li> : null}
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
