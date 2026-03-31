import { Helmet } from 'react-helmet-async';
import { motion } from 'motion/react';
import { SITE_INFO } from '@/src/lib/site';

export function Disclaimer() {
  const url = `${window.location.origin}/aviso-legal`;

  return (
    <div className="min-h-screen bg-gray-50 py-20 px-6">
      <Helmet>
        <title>Aviso Legal | RedeBrasilOfertas</title>
        <meta
          name="description"
          content="Aviso legal e transparência de afiliados da RedeBrasilOfertas."
        />
        <link rel="canonical" href={url} />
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
              O RedeBrasilOfertas participa de programas de afiliados (Shopee, Amazon, Mercado Livre e outros). Se você
              comprar por um link nosso, podemos receber comissão.
            </p>
            <p>
              <strong>Isso não gera custo adicional para você.</strong>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Isenção de Responsabilidade</h2>
            <p>
              Publicamos ofertas com objetivo informativo. Apesar do cuidado com a curadoria, não garantimos disponibilidade,
              preço final, desempenho ou qualidade dos itens ofertados por terceiros.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Variação de Preços</h2>
            <p>
              Preços e estoque podem mudar rapidamente nas lojas parceiras. O valor exibido aqui pode divergir no checkout.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Marcas Registradas</h2>
            <p>
              Marcas, logotipos e nomes de produtos pertencem aos seus respectivos titulares. O uso no portal é apenas
              referencial.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">5. Informações da Empresa</h2>
            <ul className="space-y-2">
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
