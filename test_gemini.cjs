const GEMINI_API_KEY = "AIzaSyAmKtS1TYHQCc6fkm-JIXEJeQbSpfIU_fs";
const rawTitle = "Quadro Decorativo Abstrato mulheres linhas , decoração casa Quadro Decorativo linhas Minimalistas tamanho grande Decoração para sala casa cozinha quarto Quadro decorativo Mulheres abstrata Moderno Decoração";

async function testGemini() {
  const prompt = `Aja como um especialista em ofertas e Redator de E-commerce. 
  Tarefa 1: Limpe o título do produto abaixo para ficar atraente, profissional e curto (máximo 60 caracteres). 
  Tarefa 2: Crie uma legenda curta para WhatsApp (máximo 250 caracteres) com tom engraçado, informal e VIP, use emojis. 
  Regra: Responda APENAS em JSON no formato {"title": "Título Limpo", "caption": "Legenda WhatsApp"}. 
  Produto: ${rawTitle} - R$ 45,65`;

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });
    const data = await res.json();
    console.log("Resposta Gemini (v1beta-alias):", JSON.stringify(data, null, 2));
    
    if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
       const text = data.candidates[0].content.parts[0].text;
       const parsed = JSON.parse(text);
       console.log("✅ AGORA FOI! IA TRABALHANDO:", parsed);
    }
  } catch (err) {
    console.error("Erro no teste Gemini:", err);
  }
}

testGemini();
