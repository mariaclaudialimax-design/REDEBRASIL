const token = '8514209520:AAHX7gn2iWSE0IVVtVvMXLkB0E1ampp_jZU';
const chatId = '-1003884730866';

async function testTelegram() {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  console.log(`Testando envio de mensagem para ${chatId}...`);
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: '🚨 *Teste de Integração (Robô RebeBrasil_bot)*\n\nSe você está lendo isso, a integração com o painel está funcionando com o novo token! 🚀',
        parse_mode: 'Markdown'
      })
    });
    
    const data = await res.json();
    console.log('Resposta do Telegram:', data);
  } catch(e) {
    console.error('Erro na requisição:', e);
  }
}

testTelegram();
