const express = require("express");
const readline = require("readline");
const app = express();
const PORT = 3000;

const VERIFY_TOKEN = "meu_token_secreto";
const WHATSAPP_TOKEN =
  "EAAUoAob73J8BQtdegMk7ciVsqyD5rLrkgjiZAHSNoOtKAaGS38ZCs0i2MGpzZBZAZAStIitbJu29acHi4S9UXxwnZBygZAAGswezmWpSQg7ZA0e3PBY4nT4N9l4MSj4ipSlvDebArpCok03R8KaLoj3XA41FW4GumDlffO9Uk3cWiig5mxLuzwgGhIodZAZA1calDUZA46hMYIQeS6dMldo29u2PWjDVXcZAZAzeZCwg3OlPAKenIh8saIRkbwhgHatWxLKsNZAGLvVWE2lkuwGpMTffhZBIDRNRwv3brP3roQRL0EgZD";
const PHONE_NUMBER_ID = "1006620192532334";

let conversations = {};
let currentRecipient = "5511959026414";
let autoReply = false;

async function sendTextMessage(to, message) {
  const url = `https://graph.facebook.com/v22.0/${PHONE_NUMBER_ID}/messages`;
  const payload = {
    messaging_product: "whatsapp",
    to: to,
    type: "text",
    text: { body: message },
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    return await response.json();
  } catch (error) {
    console.error("Erro ao enviar:", error);
    throw error;
  }
}

app.use(express.json());

app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post("/webhook", async (req, res) => {
  if (req.body.entry) {
    for (const entry of req.body.entry) {
      for (const change of entry.changes || []) {
        if (change.value.messages) {
          for (const msg of change.value.messages) {
            const from = msg.from;
            const content = msg.text?.body || `[${msg.type}]`;
            const timestamp = new Date().toLocaleTimeString("pt-BR");

            if (!conversations[from]) conversations[from] = [];
            conversations[from].push({ type: "received", content, timestamp });

            console.log(`\n[${timestamp}] ${from}: ${content}`);
            process.stdout.write("> ");

            if (autoReply) {
              await sendTextMessage(from, `Recebi: "${content}"`);
            }
          }
        }
        if (change.value.statuses) {
          change.value.statuses.forEach((status) => {
            console.log(`\nStatus: ${status.status}`);
            if (status.errors && status.errors.length > 0) {
              status.errors.forEach((err) => {
                console.log(`  Erro ${err.code}: ${err.title}`);
                console.log(`  ${err.message}`);
              });
            }
            process.stdout.write("> ");
          });
        }
      }
    }
  }
  res.sendStatus(200);
});

app.post("/send", async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) {
    return res
      .status(400)
      .json({ error: 'Campos "to" e "message" obrigatorios' });
  }
  try {
    const result = await sendTextMessage(to, message);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function startChat() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log("WhatsApp Chat");
  console.log(
    "Comandos: /to <numero> | /hist | /list | /auto on|off | /status",
  );
  console.log(`Destinatario: ${currentRecipient}\n`);

  function prompt() {
    rl.question("> ", async (input) => {
      const trimmed = input.trim();
      if (!trimmed) {
        prompt();
        return;
      }

      if (trimmed.startsWith("/to ")) {
        currentRecipient = trimmed.replace("/to ", "").trim();
        console.log(`Destinatario: ${currentRecipient}`);
      } else if (trimmed === "/hist") {
        const hist = conversations[currentRecipient] || [];
        console.log(`Historico com ${currentRecipient}:`);
        hist.forEach((m) =>
          console.log(
            `  [${m.timestamp}] ${m.type === "received" ? "<" : ">"} ${m.content}`,
          ),
        );
      } else if (trimmed === "/list") {
        console.log("Conversas:");
        Object.keys(conversations).forEach((num) =>
          console.log(`  ${num} (${conversations[num].length})`),
        );
      } else if (trimmed === "/auto on") {
        autoReply = true;
        console.log("Auto-reply: ON");
      } else if (trimmed === "/auto off") {
        autoReply = false;
        console.log("Auto-reply: OFF");
      } else if (trimmed === "/status") {
        console.log(`Destinatario: ${currentRecipient}`);
        console.log(`Auto-reply: ${autoReply ? "ON" : "OFF"}`);
      } else if (!trimmed.startsWith("/")) {
        const timestamp = new Date().toLocaleTimeString("pt-BR");
        if (!conversations[currentRecipient])
          conversations[currentRecipient] = [];
        conversations[currentRecipient].push({
          type: "sent",
          content: trimmed,
          timestamp,
        });

        const result = await sendTextMessage(currentRecipient, trimmed);
        console.log(result.error ? `Erro: ${result.error.message}` : "Enviado");
      }

      prompt();
    });
  }

  prompt();
}

app.listen(PORT, () => {
  console.log(`Servidor: http://localhost:${PORT}`);
  startChat();
});
