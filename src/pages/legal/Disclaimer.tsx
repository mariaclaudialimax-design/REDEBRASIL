import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function Disclaimer() {
  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Aviso Legal | RedeBrasilOfertas</title>
      </Helmet>
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto bg-white rounded-3xl shadow-sm border border-gray-100 p-8 md:p-12"
      >
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Aviso Legal</h1>
        
        <div className="prose prose-gray max-w-none space-y-6 text-gray-600">
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">1. Divulgação de Afiliados</h2>
            <p>
              O RedeBrasilOfertas participa de programas de marketing de afiliados, incluindo, mas não se limitando a, Shopee, Amazon e Mercado Livre. Isso significa que, se você clicar em um link de afiliado e fizer uma compra, podemos receber uma comissão.
            </p>
            <p>
              <strong>Isso não custa nada extra para você.</strong> Pelo contrário, muitas vezes conseguimos cupons e ofertas exclusivas para nossos usuários.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Isenção de Responsabilidade</h2>
            <p>
              O conteúdo deste site é apenas para fins informativos. Embora nos esforcemos para manter as informações precisas e atualizadas, não fazemos representações ou garantias de qualquer tipo, expressas ou implícitas, sobre a integridade, precisão, confiabilidade, adequação ou disponibilidade em relação ao site ou às informações, produtos, serviços ou gráficos relacionados contidos no site para qualquer finalidade.
            </p>
            <p>
              <strong>Qualquer confiança que você deposite em tais informações é, portanto, estritamente por sua conta e risco.</strong>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Variação de Preços</h2>
            <p>
              Os preços e a disponibilidade dos produtos podem mudar a qualquer momento no site da loja parceira. O RedeBrasilOfertas não garante que o preço exibido aqui será o mesmo no momento da sua compra.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Marcas Registradas</h2>
            <p>
              Todas as marcas registradas, logotipos e nomes de produtos mencionados neste site são de propriedade de seus respectivos donos. O uso desses nomes, marcas e logotipos não implica endosso.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Informações da Empresa</h2>
            <ul className="space-y-2">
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
