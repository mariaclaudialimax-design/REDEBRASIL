import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Política de Privacidade | RedeBrasilOfertas</title>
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
              O RedeBrasilOfertas não coleta informações pessoais de seus usuários, como nome, endereço ou CPF, para fins de navegação. Não solicitamos dados de pagamento, pois todas as compras são realizadas em sites externos.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Cookies e Rastreamento</h2>
            <p>
              Utilizamos cookies para melhorar sua experiência de navegação e para fins de análise de tráfego (Google Analytics). Além disso, nossos links de afiliados podem utilizar cookies para identificar que a indicação partiu do nosso site, o que é essencial para o funcionamento do nosso modelo de negócio.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Links para Terceiros</h2>
            <p>
              Nosso site contém links para sites externos (Shopee, Amazon, Mercado Livre, etc.). Não temos controle sobre as políticas de privacidade desses sites. Recomendamos que você leia as políticas de cada site que visitar.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Segurança</h2>
            <p>
              Embora não coletemos dados sensíveis, adotamos medidas de segurança padrão para proteger nosso site e garantir uma navegação segura para todos os usuários.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Contato</h2>
            <p>
              Se você tiver dúvidas sobre nossa política de privacidade, entre em contato conosco através de nossos canais oficiais.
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
