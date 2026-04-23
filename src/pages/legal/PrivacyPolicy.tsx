import React from 'react';
import { Helmet } from 'react-helmet-async';

export function PrivacyPolicy() {
  const url = `${window.location.origin}/politica-de-privacidade`;

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 md:py-20 md:px-6">
      <Helmet>
        <title>Política de Privacidade | RedeBrasilOfertas</title>
        <meta
          name="description"
          content="Conheça nossa política de privacidade e como tratamos seus dados na RedeBrasilOfertas."
        />
        <link rel="canonical" href={url} />
      </Helmet>

      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-sm border border-gray-100 p-8 md:p-12">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Política de Privacidade</h1>

        <div className="prose prose-gray max-w-none space-y-6 text-gray-600">
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">1. Coleta de Informações</h2>
            <p>
              Coletamos informações básicas de navegação para melhorar sua experiência. Se você se cadastrar,
              coletamos seu e-mail e nome de usuário.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Uso de Dados</h2>
            <p>
              Seus dados são usados apenas para autenticação e envio de newsletter (caso solicitado). Não vendemos seus dados a terceiros.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Cookies</h2>
            <p>
              Usamos cookies para manter sua sessão ativa e analisar o tráfego do site de forma anônima.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Links de Terceiros</h2>
            <p>
              Nosso site contém links para lojas parceiras. Uma vez que você sai do nosso site, não temos controle sobre a privacidade de outros domínios.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
