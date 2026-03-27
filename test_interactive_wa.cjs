const URL = process.env.EVOLUTION_API_URL || 'https://api-evo.redebrasilofertas.com.br';
const KEY = 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = 'Grupo 1';
const NUMBER = '120363425524725766@g.us';

async function testInteractive() {
  const encInstance = encodeURIComponent(INSTANCE);
  console.log(`🚀 Testando MENSAGEM INTERATIVA no Evolution: ${URL}/message/sendInteractive/${encInstance}`);
  
  try {
    const res = await fetch(`${URL}/message/sendInteractive/${encInstance}`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'apikey': KEY 
      },
      body: JSON.stringify({
        number: NUMBER,
        options: {
          delay: 1200,
          presence: "composing"
        },
        interactiveMessage: {
          header: {
            title: "🔥 OFERTA TESTE REDE BRASIL",
            hasMediaAttachment: true,
            mediaMessage: {
              imageMessage: {
                url: "https://redebrasilofertas.com.br/logo.png"
              }
            }
          },
          body: {
            text: "*Será que esse link fica verde?*\n\n💰 Preço: R$ 0,01"
          },
          footer: {
            text: "Rede Brasil Ofertas"
          },
          action: {
            buttons: [
              {
                buttonId: "ver_oferta",
                buttonText: {
                  displayText: "🛒 VER OFERTA"
                },
                type: 1, // Type 1 is usually URL button in some WA APIs
                nativeFlowInfo: {
                  name: "quick_reply"
                }
              },
              {
                buttonId: "link_externo",
                buttonText: {
                  displayText: "🔗 ABRIR SITE"
                },
                type: 4, // Type 4 is URL Button
                nativeFlowInfo: {
                  name: "cta_url",
                  paramsJson: JSON.stringify({
                    display_text: "🎁 Pegar Cupom",
                    url: "https://redebrasilofertas.com.br",
                    merchant_url: "https://redebrasilofertas.com.br"
                  })
                }
              }
            ]
          }
        }
      })
    });

    const data = await res.json();
    console.log("Resposta final:", JSON.stringify(data, null, 2));
    
  } catch(e) {
    console.error("ERRO:", e.message);
  }
}

testInteractive();
