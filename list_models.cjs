const GEMINI_API_KEY = "AIzaSyAmKtS1TYHQCc6fkm-JIXEJeQbSpfIU_fs";

async function listModels() {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1/models?key=${GEMINI_API_KEY}`);
    const data = await res.json();
    console.log("Modelos Disponíveis:", JSON.stringify(data.models?.map(m => m.name), null, 2));
  } catch (err) {
    console.error("Erro ao listar modelos:", err);
  }
}

listModels();
