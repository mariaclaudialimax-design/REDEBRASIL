const gemini_key = "AIzaSyAmKtS1TYHQCc6fkm-JIXEJeQbSpfIU_fs";

async function triggerMiner() {
  try {
    const res = await fetch("https://redebrasilofertas.com.br/api/shopee-auto-miner", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cron-Secret": "shopee-cron-2024" }
    });
    const data = await res.json();
    console.log("Resposta do Robô:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Erro ao disparar minerador:", err);
  }
}

triggerMiner();
