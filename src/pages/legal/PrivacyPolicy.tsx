import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function PrivacyPolicy() {
  const url = `${window.location.origin}/politica-de-privacidade`;

  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Política de Privacidade | RedeBrasilOfertas</title>
        <meta
          name="description"
          content="Saiba como a RedeBrasilOfertas trata cookies, rastreamento e dados de navegação."
        />
        <link rel="canonical" href={url} />
      </Helmet>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto bg-white rounded-3xl shadow-sm border border-gray-100 p-8 md:p-12"
      >
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Política de Privacidade</h1>

        <div className="prose prose-gray max-w-none space-y-6 text-gray-600">
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">1. Coleta de Informações</h2>
            <p>
              O RedeBrasilOfertas não coleta informações pessoais sensíveis para fins de navegação. Também não solicitamos
              dados de pagamento, pois as compras são feitas em lojas parceiras.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Cookies e Rastreamento</h2>
            <p>
              Utilizamos cookies para melhorar a experiência e para análise de tráfego. Links de afiliados também podem
              usar cookies para registrar a origem da indicação.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Links para Terceiros</h2>
            <p>
              Nosso site contém links para plataformas externas (Shopee, Amazon, Mercado Livre e outras). Recomendamos
              a leitura da política de privacidade de cada uma delas.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Segurança</h2>
            <p>
              Adotamos medidas padrão de segurança para proteger o site e a navegação dos usuários.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Contato</h2>
            <p>
              Se tiver dúvidas sobre esta política, entre em contato pelos canais oficiais:
            </p>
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
