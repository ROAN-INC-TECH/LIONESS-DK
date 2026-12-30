// 𝙱𝙾𝚃 𝙽𝙰𝙼𝙴 : 𝙻𝙸𝙾𝙽𝙴𝚂𝚂 𝙳𝙺
// 𝙱𝙾𝚃 𝙳𝙴𝚅 : 𝙼𝚁 𝚁𝙾𝙰𝙽 • 𝙳𝙴𝙼𝙾𝙽 𝙺𝙸𝙽𝙶
// 𝙼𝚈 𝙽𝚄𝙼𝙱𝙴𝚁 : +237689301479

require("./config");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const readline = require("readline");
const { handleCommand, handleGroupParticipantsUpdate } = require("./commands");

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (ans) => { rl.close(); resolve(ans.trim()); }));
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("./session");
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    printQRInTerminal: !global.phoneNumber,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "silent" })),
    },
    browser: Browsers.ubuntu("Chrome"),
  });

  // Pairing code login (PHONE_NUMBER set ho to)
  if (!sock.authState.creds.registered) {
    let number = global.phoneNumber;
    if (!number && process.stdin.isTTY) {
      number = await ask("📲 𝙿𝚕𝚜 𝚎𝚗𝚝𝚎𝚛 𝚢𝚘𝚞𝚛 𝚗𝚞𝚖𝚋𝚎𝚛 𝚠𝚒𝚝𝚑𝚘𝚞𝚝 𝚝𝚑𝚎 + ( ex 2376xxxxxxx), sweetie : ");
    }
    if (number) {
      number = number.replace(/[^0-9]/g, "");
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(number);
          console.log("\n==============================");
          console.log("  🔑 𝚈𝙾𝚄𝚁 𝙿𝙰𝙸𝚁𝙸𝙽𝙶 𝙲𝙾𝙳𝙴, 𝙱𝙰𝙱𝚈 :", code);
          console.log("  𝚆𝙷𝙰𝚃𝚂𝙰𝙿𝙿 > 𝙻𝙸𝙽𝙺𝙴𝙳 𝙳𝙴𝚅𝙸𝙲𝙴𝚂 > 𝙻𝙸𝙽𝙺 𝙿𝙷𝙾𝙽𝙴 𝙽𝚄𝙼𝙱𝙴𝚁 (𝙲𝙾𝙼𝙴 𝙾𝙽, 𝙳𝙰𝚁𝙻𝙸𝙽𝙶!)");
          console.log("==============================\n");

        } catch (e) {
          console.log("Pairing code error:", e.message);
        }
      }, 3000);
    }
  }

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log("Connection closed. Reconnect:", shouldReconnect);
      if (shouldReconnect) startBot();
      else console.log("Logged out. Delete the session folder and run again.");
    } else if (connection === "open") {
      console.log("\n╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮");
      console.log("┃    🙂  𝚆𝙴𝙻𝙲𝙾𝙼𝙴 𝙱𝚈 𝙼𝚁 𝚁𝙾𝙰𝙽  🙂    ┃");
      console.log("┃  ──────────────────────────────  ┃");
      console.log("┃  𝚃𝚎𝚕𝚎𝚐𝚛𝚊𝚖 : @MrRoanDk            ┃");
      console.log("┃  𝚆𝚑𝚊𝚝𝚜𝙰𝚙𝚙 : +237689301479        ┃");
      console.log("┃  𝙴𝙽𝙹𝙾𝚈 𝙻𝙸𝙾𝙽𝙴𝚂𝚂-𝙳𝙺                ┃");
      console.log("╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯");
      console.log(`✅ ${global.botName} 𝙷𝙰𝚂 𝙱𝙴𝙴𝙽 𝚂𝚄𝙲𝙲𝙴𝚂𝙵𝚄𝙻𝙻𝚈 𝙻𝙸𝙽𝙺𝙴𝙳 𝚃𝙾 𝚈𝙾𝚄𝚁 𝙳𝙴𝚅𝙸𝙲𝙴 !`);
      console.log(`🔣 Prefix: ${global.prefix}  |  𝚂𝚎𝚗𝚍 ${global.prefix}menu 𝚃𝚘 𝚄𝚜𝚎 𝙻𝚒𝚘𝚗𝚎𝚜𝚜\n`);
    }
  });

  // Messages de bienvenue / au revoir (si activés via .welcome et .goodbye)
  sock.ev.on("group-participants.update", async (update) => {
    try {
      await handleGroupParticipantsUpdate({ sock, ...update });
    } catch (e) {
      console.log("Welcome/goodbye error:", e.message);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    try {
      const msg = messages[0];
      if (!msg.message) return;
      const from = msg.key.remoteJid;
      const isGroup = from.endsWith("@g.us");
      const sender = isGroup ? msg.key.participant || from : from;
      const body =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        msg.message.videoMessage?.caption ||
        "";

      let command = null;
      let args = [];
      if (body.startsWith(global.prefix)) {
        const parts = body.slice(global.prefix.length).trim().split(/\s+/);
        command = parts[0].toLowerCase();
        args = parts.slice(1);
      }

      await handleCommand({ sock, msg, from, sender, isGroup, command, args, body });
    } catch (e) {
      console.log("Message error:", e.message);
    }
  });
}

startBot().catch((e) => console.log("Start error:", e));
