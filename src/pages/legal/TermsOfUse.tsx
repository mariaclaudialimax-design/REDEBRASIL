import React from 'react';
import { Helmet } from 'react-helmet-async';

export function TermsOfUse() {
  const url = `${window.location.origin}/termos-de-uso`;

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 md:py-20 md:px-6">
      <Helmet>
        <title>Termos de Uso | RedeBrasilOfertas</title>
        <meta
          name="description"
          content="Termos e condições de uso da plataforma RedeBrasilOfertas."
        />
        <link rel="canonical" href={url} />
      </Helmet>

      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-sm border border-gray-100 p-8 md:p-12">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Termos de Uso</h1>

        <div className="prose prose-gray max-w-none space-y-6 text-gray-600">
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">1. Aceitação dos Termos</h2>
            <p>
              Ao acessar o RedeBrasilOfertas, você concorda em cumprir estes termos de serviço e todas as leis aplicáveis.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">2. Uso do Serviço</h2>
            <p>
              Nosso serviço é meramente informativo. Facilitamos o acesso a ofertas de terceiros, mas a transação comercial ocorre sempre no site da loja parceira.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">3. Limitação de Responsabilidade</h2>
            <p>
              Não nos responsabilizamos por compras efetuadas em sites externos, nem por variações de preço ou disponibilidade de estoque.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-4">4. Propriedade Intelectual</h2>
            <p>
              O conteúdo deste site (textos, design) é de nossa propriedade. Logos de lojas parceiras pertencem aos seus respectivos donos.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
