// commands.js — all bot commands (group management & utilities)
const fs = require("fs");
const path = require("path");
const { buildMenu } = require("./menu");
const { LINK, getChannel, channelContext } = require("./channel");

const startTime = Date.now();
// Groups where antilink is enabled (in-memory: reset on restart)
const antilinkGroups = new Set();
const antibotGroups = new Set();
const antispamGroups = new Set();
const antipurgeGroups = new Set();
const antidemoteGroups = new Set();
const spamTracker = new Map(); // "group_user" -> message timestamps
const purging = new Set(); // groups where a mass removal is running
// Bot mode: "public" (everyone) or "private" (owner only) — reset on restart
let botMode = "private";
// Warnings per group: key "groupId_userId" -> count
const warnings = new Map();
// Settings per group (welcome, goodbye, rules, antibadword...) — in-memory
const groupSettings = new Map();

// Sauvegarde des réglages sur disque (survit aux redémarrages)
const DATA = path.join(__dirname, "data.json");
try {
  const d = JSON.parse(fs.readFileSync(DATA, "utf8"));
  d.antilink.forEach((g) => antilinkGroups.add(g));
  d.antibot.forEach((g) => antibotGroups.add(g));
  (d.antispam || []).forEach((g) => antispamGroups.add(g));
  (d.antipurge || []).forEach((g) => antipurgeGroups.add(g));
  (d.antidemote || []).forEach((g) => antidemoteGroups.add(g));
  d.warnings.forEach(([k, v]) => warnings.set(k, v));
  d.settings.forEach(([k, v]) => groupSettings.set(k, v));
  botMode = d.mode;
  if (d.prefix) global.prefix = d.prefix;
  global.autoread = !!d.autoread;
  global.autotyping = !!d.autotyping;
} catch (e) {
  if (e.code !== "ENOENT") console.log("Unreadable data.json:", e.message);
}
function save() {
  fs.writeFileSync(DATA, JSON.stringify({
    antilink: [...antilinkGroups], antibot: [...antibotGroups], antispam: [...antispamGroups],
    antipurge: [...antipurgeGroups], antidemote: [...antidemoteGroups], warnings: [...warnings],
    settings: [...groupSettings], mode: botMode,
    prefix: global.prefix, autoread: !!global.autoread, autotyping: !!global.autotyping,
  }));
}

const FOOTER = "\n· • — — — ✦ ⋅ 🎀 ⋅ ✦ — — — • ·\n✦ *𝙿𝙾𝚆𝙴𝚁𝙴𝙳 𝙱𝚈 𝙳𝙴𝙼𝙾𝙽 𝙺𝙸𝙽𝙶*";

function styleMsg(title, body) {
  return `🌸 *${title}* 🌸\n${body}${FOOTER}`;
}

function getSettings(groupId) {
  if (!groupSettings.has(groupId)) {
    groupSettings.set(groupId, {
      welcome: false,
      goodbye: false,
      welcomeMsg: `🎀 *Welcome, darling!*\n✧ {user} just joined *{group}*~ ✨${FOOTER}`,
      goodbyeMsg: `🌷 *Goodbye, sweetie!*\n✧ {user} left *{group}*... hope to see you again! 🖤${FOOTER}`,
      rules: null,
      antibadword: false,
      badwords: [],
    });
  }
  return groupSettings.get(groupId);
}

const QUOTES = [
  "The only limit to our realization of tomorrow will be our doubts of today. ✨",
  "Success is falling seven times and standing up eight, darling. 👑",
  "Soft heart, sharp mind, unstoppable energy. 🌷",
  "The best way to predict the future is to create it yourself. 🌸",
  "A pessimist sees difficulty in every opportunity; a queen sees opportunity in every difficulty. 🖤",
  "You never know how far you can go until you step into your power. ✧",
];

const JOKES = [
  "Why do divers always fall backwards into the water? Because if they fell forwards, they'd still be in the boat, silly! 😂",
  "Why did the computer catch a cold? Because it left its Windows open! 🎀",
  "What do you call a fake noodle? An impasta! ✨",
  "Why don't scientists trust atoms? Because they make up everything, sweetie! 🌸",
  "Why did the smartphone need glasses? Because it lost all its contacts! 🌷",
];

function runtime() {
  const s = Math.floor((Date.now() - startTime) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${m}m ${sec}s`;
}

async function getGroupInfo(sock, groupId) {
  const metadata = await sock.groupMetadata(groupId);
  const admins = metadata.participants.filter((p) => p.admin).flatMap((p) => [p.id, p.phoneNumber, p.lid].filter(Boolean));
  return { metadata, admins };
}

const PHOTO = path.join(__dirname, "assets", "lioness.jpg");

// Every text message leaves with lioness.jpg (falls back to plain text if the image fails)
function withPhoto(sock) {
  const send = async (jid, content, opts) => {
    if (content.text && !content.edit) {
      const { text, ...rest } = content;
      try {
        return await sock.sendMessage(jid, { ...rest, image: fs.readFileSync(PHOTO), caption: text }, opts);
      } catch (e) {
        console.log("Photo error:", e.message);
      }
    }
    return sock.sendMessage(jid, content, opts);
  };
  return new Proxy(sock, {
    get: (t, key) => (key === "sendMessage" ? send : typeof t[key] === "function" ? t[key].bind(t) : t[key]),
  });
}

const num = (jid) => String(jid || "").split("@")[0].split(":")[0];
const idsOf = (p) => [p.id, p.phoneNumber, p.lid].filter(Boolean).map(num);
const isMe = (sock, p) => {
  const mine = [sock.user?.id, sock.user?.lid].filter(Boolean).map(num);
  return idsOf(p).some((n) => mine.includes(n));
};
const findMember = (metadata, jid) => metadata.participants.find((p) => idsOf(p).includes(num(jid)));
const isOwnerMember = (p) => idsOf(p).some((n) => isOwner(n));
const isPrivileged = (msg, sender) =>
  msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Heuristic only: WhatsApp does not say which messages come from a bot
const looksLikeBot = (id = "") => (/^BAE5/.test(id) && id.length === 16) || /[^0-9A-F]/.test(id);

// Extracts target JID(s) from mention, quoted message, or typed number
function extractTargets(msg, args) {
  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (mentioned.length) return mentioned;
  if (quoted) return [quoted];
  if (args[0]) return [args[0].replace(/[^0-9]/g, "") + "@s.whatsapp.net"];
  return [];
}

// Checks if sender is the owner (number configured in config.js / OWNER_NUMBER)
function isOwner(sender) {
  const senderNumber = sender.split("@")[0].split(":")[0];
  const owners = String(global.owner || "").split(",").map(n => n.replace(/[^0-9]/g, ""));
  return owners.includes(senderNumber);
}

// Textual true/false ("on"/"off", "yes"/"no"...) -> boolean or null
function parseOnOff(word) {
  const w = (word || "").toLowerCase();
  if (["on", "yes", "enable", "true"].includes(w)) return true;
  if (["off", "no", "disable", "false"].includes(w)) return false;
  return null;
}

// Safe arithmetic evaluator (digits + () + - * / % .)
function safeCalc(expression) {
  const cleaned = (expression || "").replace(/\s+/g, "");
  if (!cleaned) throw new Error("Expression is empty, sweetie.");
  if (!/^[0-9+\-*/%.()]+$/.test(cleaned)) {
    throw new Error("Only numbers and + - * / % ( ) operators are allowed, darling.");
  }
  // eslint-disable-next-line no-new-func
  const result = Function(`"use strict"; return (${cleaned});`)();
  if (typeof result !== "number" || !isFinite(result)) throw new Error("Invalid result, babe.");
  return result;
}

// Downloads media buffer from quoted message or current message
async function downloadQuotedOrDirectMedia(sock, msg, type) {
  const { downloadMediaMessage } = require("@whiskeysockets/baileys");
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const target = quoted
    ? { message: quoted, key: { remoteJid: msg.key.remoteJid } }
    : msg;
  const hasType = quoted ? !!quoted[type] : !!msg.message?.[type];
  if (!hasType) return null;
  return downloadMediaMessage(target, "buffer", {});
}

async function videoToWebp(buffer) {
  const os = require("os");
  const { execFile } = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stk-"));
  const input = path.join(dir, "in.mp4"), out = path.join(dir, "out.webp");
  try {
    fs.writeFileSync(input, buffer);
    await new Promise((res, rej) => execFile("ffmpeg", ["-i", input, "-t", "6", "-vf",
      "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=rgba",
      "-loop", "0", "-an", "-vcodec", "libwebp", "-q:v", "50", out], (e) => (e ? rej(new Error("ffmpeg is required")) : res())));
    return fs.readFileSync(out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function run(cmd, args) {
  const { execFile } = require("child_process");
  return new Promise((res, rej) =>
    execFile(cmd, args, { cwd: __dirname, timeout: 180000 }, (e, out) => (e ? rej(e) : res(out.trim()))));
}

// Change le nom du pack et l'auteur (métadonnées EXIF du sticker)
async function renameSticker(buffer, pack, author) {
  const webp = require("node-webpmux");
  const json = Buffer.from(JSON.stringify({ "sticker-pack-id": "lioness-dk", "sticker-pack-name": pack, "sticker-pack-publisher": author, emojis: ["🎀"] }));
  const head = Buffer.from([0x49,0x49,0x2a,0x00,0x08,0x00,0x00,0x00,0x01,0x00,0x41,0x57,0x07,0x00,0x00,0x00,0x00,0x00,0x16,0x00,0x00,0x00]);
  head.writeUInt32LE(json.length, 14);
  const img = new webp.Image();
  await img.load(buffer);
  img.exif = Buffer.concat([head, json]);
  return img.save(null);
}

async function handleCommand({ sock: rawSock, msg, from, sender, isGroup, command, args, body }) {
  const sock = withPhoto(rawSock);
  const reply = (title, bodyText) =>
    sock.sendMessage(from, { text: styleMsg(title, bodyText) }, { quoted: msg });
  const prefix = global.prefix;

  // ---- Protections: group admins, owner and the bot itself are exempt ----
  if (isGroup && !msg.key.fromMe && !isOwner(sender)) {
    const isLink = antilinkGroups.has(from) && /(chat\.whatsapp\.com\/|whatsapp\.com\/channel\/)[A-Za-z0-9]+/i.test(body);
    const isBot = antibotGroups.has(from) && looksLikeBot(msg.key.id);
    const isPurge = antipurgeGroups.has(from) && /^[.!#\/]\s*(kickall|oneshot)\b/i.test(body);
    let spamCount = 0;
    if (antispamGroups.has(from) && !msg.message.reactionMessage && !msg.message.protocolMessage) {
      const key = `${from}_${sender}`;
      const now = Date.now();
      const times = (spamTracker.get(key) || []).filter((t) => now - t < 7000);
      times.push(now);
      spamTracker.set(key, times);
      spamCount = times.length;
    }
    if (isLink || isBot || isPurge || spamCount > 5) {
      try {
        const { admins } = await getGroupInfo(sock, from);
        const isAdmin = admins.includes(sender);
        if (isPurge && isAdmin) {
          await sock.groupParticipantsUpdate(from, [sender], "demote");
          await reply("ANTIPURGE", "✧ Purge attempt detected: you have been demoted. 🛡️");
          return;
        }
        if (!isAdmin) {
          if (isLink) {
            await sock.sendMessage(from, { delete: msg.key });
            await sock.groupParticipantsUpdate(from, [sender], "remove");
            await reply("ANTILINK", "✧ Link detected: member removed. 🖤");
            return;
          }
          if (isBot) {
            await sock.sendMessage(from, { delete: msg.key });
            return;
          }
          if (spamCount > 5) {
            await sock.sendMessage(from, { delete: msg.key });
            if (spamCount === 6) await reply("ANTISPAM", "✧ Slow down! Keep spamming and you will be removed. ⚠️");
            if (spamCount === 10) await sock.groupParticipantsUpdate(from, [sender], "remove");
            return;
          }
        }
      } catch (e) {
        console.log("Protection error (is the bot admin?):", e.message);
      }
    }
  }

  // ---- Anti-badword: checked on EVERY group message, even without prefix ----
  if (isGroup) {
    const settings = getSettings(from);
    if (settings.antibadword && settings.badwords.length && body) {
      const lower = body.toLowerCase();
      const hit = settings.badwords.some((w) => lower.includes(w));
      if (hit) {
        try {
          const { admins } = await getGroupInfo(sock, from);
          if (!admins.includes(sender)) {
            await sock.sendMessage(from, { delete: msg.key });
            await reply("BADWORD FILTER", "✧ Watch that mouth, sweetie! Forbidden word deleted. 🌷");
            return;
          }
        } catch (e) {
          // Bot probably isn't admin
        }
      }
    }
  }

  if (!command) return;

  // In private mode, only the owner can use the bot
  if (botMode === "private" && !(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return;

  try {
  switch (command) {
    case "ping": {
      const start = Date.now();
      await sock.sendMessage(from, { react: { text: "🎀", key: msg.key } });
      return reply("PONG", `✧ Speed: *${Date.now() - start}ms* — smooth & fabulous! ✨`);
    }

    case "alive": {
      return reply("ALIVE", `✧ *${global.botName}* is online and looking gorgeous!\n✧ Runtime: *${runtime()}* ⏳`);
    }

    case "runtime": {
      return reply("RUNTIME", `✧ I've been up and glowing for *${runtime()}*! ⏳`);
    }

    case "owner": {
      const ownerNumber = String(global.owner || "").replace(/[^0-9]/g, "");
      return sock.sendMessage(
        from,
        {
          contacts: {
            displayName: "Owner",
            contacts: [
              {
                vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:Owner\nTEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}\nEND:VCARD`,
              },
            ],
          },
        },
        { quoted: msg }
      ).catch(() => reply("OWNER", `✧ Reach my king here: wa.me/${ownerNumber} 👑`));
    }

    case "repo":
    case "sc":
    case "script": {
      return reply("REPOSITORY", "✧ Source code: https://github.com/ROAN-INC-TECH/LIONESS-DK 📦");
    }

    case "menu":
    case "lioness": {
      const text = buildMenu({ botName: global.botName, prefix: global.prefix, owner: global.owner, ownerName: global.ownerName, runtime: runtime() });
      const imgPath = path.join(__dirname, "assets", "lioness.jpg");
      // Essaie : image + carte, puis texte + carte, puis texte simple
      const limit = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("délai dépassé")), 20000))]);
      const contextInfo = await limit(channelContext(sock)).catch(() => ({}));
      const tries = [
        ["image", () => ({ image: fs.readFileSync(imgPath), caption: text, contextInfo })],
        ["texte + chaîne", () => ({ text, contextInfo })],
        ["texte simple", () => ({ text })],
      ];
      for (const [label, content] of tries) {
        try {
          return await limit(sock.sendMessage(from, content(), { quoted: msg }));
        } catch (e) {
          console.log(`Menu (${label}) :`, e.message);
        }
      }
      return;
    }

    case "channel":
    case "chaine": {
      return sock.sendMessage(from, { text: styleMsg("CHANNEL", `✧ ${LINK}`), contextInfo: await channelContext(sock) }, { quoted: msg });
    }

    case "follow": {
      // Seul le compte connecté (ou l'owner) peut abonner ce compte
      if (!(msg.key.fromMe || isOwner(sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const ch = await getChannel(sock);
      try {
        if (!ch) throw new Error("not found");
        await sock.newsletterFollow(ch.jid);
        return reply("CHANNEL", "✧ You are now following the channel! 🎀");
      } catch (e) {
        return reply("CHANNEL", `✧ Follow it here: ${LINK}`);
      }
    }

    case "tagall": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { metadata } = await getGroupInfo(sock, from);
      const header = args.join(" ") || "📢 Attention everyone, darlings!";
      const mentions = metadata.participants.map((p) => p.id);
      let text = `🌸 *${header}* 🌸\n\n`;
      mentions.forEach((id) => (text += `✧ @${id.split("@")[0]}\n`));
      text += FOOTER;
      return sock.sendMessage(from, { text, mentions }, { quoted: msg });
    }

    case "hidetag": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { metadata } = await getGroupInfo(sock, from);
      const text = args.join(" ") || "📢 Important note from the squad~";
      const mentions = metadata.participants.map((p) => p.id);
      return sock.sendMessage(from, { text: styleMsg("HIDETAG", `✧ ${text}`), mentions }, { quoted: msg });
    }

    case "kick": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("KICK", "✧ Mention or reply to the member you want out, babe. ❓");
      try {
        await sock.groupParticipantsUpdate(from, targets, "remove");
        return reply("KICK", "✧ Done! Member(s) removed cleanly. ✨");
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ Give me admin rights first so I can handle it! 👑");
      }
    }

    case "add": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      if (!args[0]) return reply("ADD", `✧ Drop a number like: *${prefix}add 2126xxxxxxxx*`);
      const number = args[0].replace(/[^0-9]/g, "") + "@s.whatsapp.net";
      try {
        await sock.groupParticipantsUpdate(from, [number], "add");
        return reply("ADD", "✧ Added to the group! Welcome~ 🎀");
      } catch (e) {
        return reply("ADD FAILED", "✧ Couldn't add them (invalid number, privacy settings, or I'm not admin).");
      }
    }

    case "promote": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("PROMOTE", "✧ Mention or reply to the member to promote, babe.");
      try {
        await sock.groupParticipantsUpdate(from, targets, "promote");
        return reply("PROMOTE", "✧ Crowned! Member(s) promoted to admin. 👑");
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to promote someone, darling.");
      }
    }

    case "demote": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("DEMOTE", "✧ Mention or reply to the member to demote, babe.");
      if (antidemoteGroups.has(from) && !isPrivileged(msg, sender)) {
        await sock.groupParticipantsUpdate(from, [sender], "demote").catch(() => {});
        return reply("ANTIDEMOTE", "✧ Demoting admins is locked here: you have been demoted. 🛡️");
      }
      try {
        await sock.groupParticipantsUpdate(from, targets, "demote");
        return reply("DEMOTE", "✧ Done! Admin role removed. ✨");
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to demote someone, darling.");
      }
    }

    case "group": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const action = args[0]?.toLowerCase();
      if (action !== "open" && action !== "close") return reply("GROUP", `✧ Use *${prefix}group open* or *${prefix}group close*.`);
      try {
        await sock.groupSettingUpdate(from, action === "close" ? "announcement" : "not_announcement");
        return reply(
          "GROUP",
          action === "close"
            ? "✧ Group locked! Only admins can chat right now. 🔒"
            : "✧ Group unlocked! Everyone can chat again, darlings. 🔓"
        );
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to change group settings, babe.");
      }
    }

    case "antilink":
    case "antibot":
    case "antispam":
    case "antipurge":
    case "antidemote": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!(isPrivileged(msg, sender) || admins.includes(sender))) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const value = parseOnOff(args[0]);
      const title = command.toUpperCase();
      if (value === null) return reply(title, `✧ Use *${prefix}${command} on* or *${prefix}${command} off*.`);
      const set = { antilink: antilinkGroups, antibot: antibotGroups, antispam: antispamGroups, antipurge: antipurgeGroups, antidemote: antidemoteGroups }[command];
      value ? set.add(from) : set.delete(from);
      return reply(title, `✧ ${title}: *${value ? "ON" : "OFF"}* (the bot must be admin).`);
    }

    case "kickall":
    case "oneshot":
    case "promoteall":
    case "demoteall": {
      const title = command.toUpperCase();
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { metadata, admins } = await getGroupInfo(sock, from);
      // Group admin required: being the bot owner is not enough to wipe someone's group
      if (!(msg.key.fromMe || admins.includes(sender))) return reply("ACCESS DENIED", "✧ Group admins only, sweetie! 🖤");
      if (!metadata.participants.some((p) => p.admin && isMe(sock, p))) return reply("ADMIN REQUIRED", "✧ Give me admin rights first! 👑");

      const removal = command === "kickall" || command === "oneshot";
      if (removal && antipurgeGroups.has(from)) return reply("ANTIPURGE", `✧ Antipurge is *ON*. Use *${prefix}antipurge off* first. 🛡️`);
      if (command === "demoteall" && antidemoteGroups.has(from) && !isPrivileged(msg, sender)) {
        await sock.groupParticipantsUpdate(from, [sender], "demote").catch(() => {});
        return reply("ANTIDEMOTE", "✧ Demoting admins is locked here: you have been demoted. 🛡️");
      }

      const me = findMember(metadata, sender);
      const targets = metadata.participants.filter((p) => {
        if (isMe(sock, p) || isOwnerMember(p) || p === me) return false;
        if (command === "demoteall") return p.admin && p.admin !== "superadmin";
        return !p.admin;
      }).map((p) => p.id);
      if (!targets.length) return reply(title, "✧ Nobody to process.");

      const action = removal ? "remove" : command === "promoteall" ? "promote" : "demote";
      const size = command === "kickall" ? 20 : targets.length;
      if (removal) purging.add(from); // no goodbye flood during a mass removal
      let done = 0;
      try {
        for (let i = 0; i < targets.length; i += size) {
          const res = await sock.groupParticipantsUpdate(from, targets.slice(i, i + size), action);
          done += res.filter((r) => String(r.status) === "200").length;
          if (i + size < targets.length) await pause(2000);
        }
      } catch (e) {
        return reply(`${title} FAILED`, `✧ Stopped after ${done}/${targets.length}: ${e.message}`);
      } finally {
        if (removal) setTimeout(() => purging.delete(from), 15000);
      }
      return reply(title, `✧ Done: *${done}/${targets.length}* member(s) processed. ✨`);
    }

    case "link": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      try {
        const code = await sock.groupInviteCode(from);
        return reply("INVITE LINK", `✧ https://chat.whatsapp.com/${code} 🔗`);
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to fetch the invite link, sweetie.");
      }
    }

    case "revoke": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      try {
        const code = await sock.groupRevokeInvite(from);
        return reply("NEW LINK", `✧ Fresh link ready: https://chat.whatsapp.com/${code} ✨`);
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to reset the link, darling.");
      }
    }

    case "setname": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const name = args.join(" ");
      if (!name) return reply("SET NAME", "✧ Tell me the new group name, babe!");
      try {
        await sock.groupUpdateSubject(from, name);
        return reply("SET NAME", "✧ Group name updated to perfection! 🎀");
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to rename the group.");
      }
    }

    case "setdesc": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const desc = args.join(" ");
      if (!desc) return reply("SET DESC", "✧ Give me the new group description, sweetie!");
      try {
        await sock.groupUpdateDescription(from, desc);
        return reply("SET DESC", "✧ Group description updated! ✨");
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to update the description.");
      }
    }

    case "groupinfo": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { metadata, admins } = await getGroupInfo(sock, from);
      return reply(
        "GROUP INFO",
        `✧ Name: *${metadata.subject}*\n` +
          `✧ Members: *${metadata.participants.length}*\n` +
          `✧ Admins: *${metadata.participants.filter((p) => p.admin).length}*\n` +
          `✧ Description: ${metadata.desc || "None yet"}`
      );
    }

    case "warn": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("WARN", "✧ Mention or reply to the member to warn, babe.");
      const reason = args.slice(1).join(" ") || "No reason specified";
      const key = `${from}_${targets[0]}`;
      const count = (warnings.get(key) || 0) + 1;
      warnings.set(key, count);
      if (count >= 3) {
        try {
          await sock.groupParticipantsUpdate(from, targets, "remove");
          warnings.delete(key);
          return sock.sendMessage(
            from,
            { text: styleMsg("MAX WARNINGS", `✧ @${targets[0].split("@")[0]} hit *3/3* warnings and was removed. 🚫`), mentions: [targets[0]] },
            { quoted: msg }
          );
        } catch (e) {
          return reply("ADMIN REQUIRED", `✧ @${targets[0].split("@")[0]} hit 3/3 warnings, but I need admin rights to remove them.`);
        }
      }
      return sock.sendMessage(
        from,
        {
          text: styleMsg("WARNING", `✧ @${targets[0].split("@")[0]} warned (*${count}/3*)\n✧ Reason: ${reason}`),
          mentions: [targets[0]],
        },
        { quoted: msg }
      );
    }

    case "resetwarn": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("RESET WARN", "✧ Mention or reply to the member, babe.");
      warnings.delete(`${from}_${targets[0]}`);
      return reply("RESET WARN", "✧ Clean slate! Warnings reset. ✨");
    }

    case "warnings": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const targets = extractTargets(msg, args);
      const target = targets[0] || sender;
      const count = warnings.get(`${from}_${target}`) || 0;
      return sock.sendMessage(
        from,
        { text: styleMsg("WARNINGS", `✧ @${target.split("@")[0]} has *${count}/3* warning(s).`), mentions: [target] },
        { quoted: msg }
      );
    }

    case "welcome": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const value = parseOnOff(args[0]);
      if (value === null) return reply("WELCOME", `✧ Use *${prefix}welcome on* or *${prefix}welcome off*.`);
      getSettings(from).welcome = value;
      return reply("WELCOME", value ? "✧ Welcome messages are now *ON*! 🎀" : "✧ Welcome messages are now *OFF*.");
    }

    case "goodbye": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const value = parseOnOff(args[0]);
      if (value === null) return reply("GOODBYE", `✧ Use *${prefix}goodbye on* or *${prefix}goodbye off*.`);
      getSettings(from).goodbye = value;
      return reply("GOODBYE", value ? "✧ Goodbye messages are now *ON*. 🌷" : "✧ Goodbye messages are now *OFF*.");
    }

    case "setwelcome": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const text = args.join(" ");
      if (!text) return reply("SET WELCOME", `✧ Use *${prefix}setwelcome <text>* (variables: {user}, {group}).`);
      getSettings(from).welcomeMsg = `${text}${FOOTER}`;
      return reply("SET WELCOME", "✧ Custom welcome message saved! ✨");
    }

    case "setgoodbye": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const text = args.join(" ");
      if (!text) return reply("SET GOODBYE", `✧ Use *${prefix}setgoodbye <text>* (variables: {user}, {group}).`);
      getSettings(from).goodbyeMsg = `${text}${FOOTER}`;
      return reply("SET GOODBYE", "✧ Custom goodbye message saved! 🖤");
    }

    case "rules": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const rules = getSettings(from).rules;
      return reply("GROUP RULES", rules ? `✧ ${rules}` : `✧ No rules set yet. An admin can use *${prefix}setrules <text>*.`);
    }

    case "setrules": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const text = args.join(" ");
      if (!text) return reply("SET RULES", `✧ Use *${prefix}setrules <text>*.`);
      getSettings(from).rules = text;
      return reply("SET RULES", "✧ Group rules saved! 📜");
    }

    case "badword": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const settings = getSettings(from);
      const sub = args[0]?.toLowerCase();
      if (sub === "add" && args[1]) {
        settings.badwords.push(args[1].toLowerCase());
        settings.antibadword = true;
        return reply("BADWORD", "✧ Word added & filter enabled, darling! 🛡️");
      }
      if (sub === "remove" && args[1]) {
        settings.badwords = settings.badwords.filter((w) => w !== args[1].toLowerCase());
        return reply("BADWORD", "✧ Word removed from the filter list. ✨");
      }
      if (sub === "list") {
        return reply("BADWORD LIST", settings.badwords.length ? `✧ ${settings.badwords.join(", ")}` : "✧ No filtered words yet.");
      }
      if (sub === "on" || sub === "off") {
        settings.antibadword = sub === "on";
        return reply("BADWORD", settings.antibadword ? "✧ Badword filter *ON*. 🛡️" : "✧ Badword filter *OFF*.");
      }
      return reply("BADWORD", `✧ Use *${prefix}badword add|remove|list <word>* or *${prefix}badword on|off*.`);
    }

    case "poll": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const parts = args.join(" ").split("|").map((p) => p.trim()).filter(Boolean);
      if (parts.length < 3) return reply("POLL", `✧ Use *${prefix}poll Question | Option1 | Option2 | ...*`);
      const [question, ...options] = parts;
      return sock.sendMessage(from, { poll: { name: question, values: options, selectableCount: 1 } }, { quoted: msg });
    }

    case "delete":
    case "del": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const quotedKey = msg.message?.extendedTextMessage?.contextInfo;
      if (!quotedKey?.stanzaId) return reply("DELETE", "✧ Reply to the message you want me to delete, babe.");
      try {
        await sock.sendMessage(from, {
          delete: { remoteJid: from, fromMe: false, id: quotedKey.stanzaId, participant: quotedKey.participant },
        });
        return;
      } catch (e) {
        return reply("ADMIN REQUIRED", "✧ I need admin rights to delete that message, sweetie.");
      }
    }

    case "setppgroup": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      try {
        const buffer = await downloadQuotedOrDirectMedia(sock, msg, "imageMessage");
        if (!buffer) return reply("SET PP", `✧ Send or reply to an image with *${prefix}setppgroup*.`);
        await sock.updateProfilePicture(from, buffer);
        return reply("SET PP", "✧ Group photo looks fabulous now! 🎀");
      } catch (e) {
        return reply("SET PP FAILED", `✧ Couldn't update the photo: ${e.message}`);
      }
    }

    // ==================== UTILITIES ====================

    case "sticker":
    case "s": {
      try {
        const image = await downloadQuotedOrDirectMedia(sock, msg, "imageMessage");
        const video = image ? null : await downloadQuotedOrDirectMedia(sock, msg, "videoMessage");
        if (!image && !video) return reply("STICKER", `✧ Send or reply to an image/video with *${prefix}sticker*.`);
        let webp;
        if (image) {
          const sharp = require("sharp");
          webp = await sharp(image).resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
        } else {
          webp = await videoToWebp(video); // nécessite ffmpeg
        }
        return sock.sendMessage(from, { sticker: webp }, { quoted: msg });
      } catch (e) {
        return reply("STICKER FAILED", `✧ Couldn't make that sticker, babe: ${e.message}`);
      }
    }

    case "toimg": {
      const sticker = await downloadQuotedOrDirectMedia(sock, msg, "stickerMessage");
      if (!sticker) return reply("TOIMG", `✧ Reply to a sticker with *${prefix}toimg*.`);
      try {
        const png = await require("sharp")(sticker).png().toBuffer();
        return sock.sendMessage(from, { image: png }, { quoted: msg });
      } catch (e) {
        return reply("TOIMG", `✧ Conversion failed: ${e.message}`);
      }
    }

    case "take": {
      const sticker = await downloadQuotedOrDirectMedia(sock, msg, "stickerMessage");
      if (!sticker) return reply("TAKE", `✧ Reply to a sticker with *${prefix}take Pack | Author*.`);
      const [pack, author] = args.join(" ").split("|").map((x) => x.trim());
      try {
        const out = await renameSticker(sticker, pack || global.botName, author || global.ownerName);
        return sock.sendMessage(from, { sticker: out }, { quoted: msg });
      } catch (e) {
        return reply("TAKE", `✧ Failed: ${e.message}`);
      }
    }

    case "setprefix":
    case "autoread":
    case "autotyping": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      if (command === "setprefix") {
        const value = args[0];
        if (!value || value.length > 3) return reply("PREFIX", `✧ Example: *${prefix}setprefix !* (3 characters max)`);
        global.prefix = value;
        return reply("PREFIX", `✧ New prefix: *${value}*`);
      }
      const on = parseOnOff(args[0]);
      if (on === null) return reply(command.toUpperCase(), `✧ Use *${prefix}${command} on | off*.`);
      global[command] = on;
      return reply(command.toUpperCase(), `✧ ${command}: *${on ? "ON" : "OFF"}*`);
    }

    case "update": {
      // Réservé au compte connecté : cette commande installe du nouveau code
      if (!msg.key.fromMe) return reply("UPDATE", "✧ Connected account only.");
      try {
        const before = await run("git", ["rev-parse", "HEAD"]);
        await run("git", ["pull", "--ff-only"]);
        if (before === (await run("git", ["rev-parse", "HEAD"]))) return reply("UPDATE", "✧ Already up to date ✨");
        await run("npm", ["install", "--omit=dev"]);
        await reply("UPDATE", "✧ Update installed, restarting... ♻️");
        process.exit(0);
      } catch (e) {
        return reply("UPDATE FAILED", `✧ ${e.message.slice(0, 300)}`);
      }
    }

    case "quote": {
      return reply("QUOTE", `✧ ${QUOTES[Math.floor(Math.random() * QUOTES.length)]}`);
    }

    case "joke":
    case "blague": {
      return reply("JOKE", `✧ ${JOKES[Math.floor(Math.random() * JOKES.length)]}`);
    }

    case "calc": {
      const expr = args.join(" ");
      try {
        const result = safeCalc(expr);
        return reply("CALC", `✧ *${expr}* = *${result}* 🧮`);
      } catch (e) {
        return reply("CALC ERROR", `✧ ${e.message}`);
      }
    }

    case "profile":
    case "pp": {
      const targets = extractTargets(msg, args);
      const target = targets[0] || sender;
      try {
        const url = await sock.profilePictureUrl(target, "image");
        return sock.sendMessage(
          from,
          { image: { url }, caption: styleMsg("PROFILE PIC", `✧ @${target.split("@")[0]} 🖼️`), mentions: [target] },
          { quoted: msg }
        );
      } catch (e) {
        return reply("PROFILE PIC", "✧ No profile photo found (missing or private, sweetie).");
      }
    }

    case "report": {
      const text = args.join(" ");
      if (!text) return reply("REPORT", `✧ Use *${prefix}report <your message>*.`);
      const ownerJid = String(global.owner || "").replace(/[^0-9]/g, "") + "@s.whatsapp.net";
      try {
        await sock.sendMessage(ownerJid, {
          text: styleMsg("NEW REPORT", `✧ From: wa.me/${sender.split("@")[0]}\n✧ Message: ${text}`),
        });
        return reply("REPORT", "✧ Sent straight to my king! He'll check it soon. 💌");
      } catch (e) {
        return reply("REPORT FAILED", "✧ Couldn't deliver your report right now, darling.");
      }
    }

    // ==================== OWNER COMMANDS ====================

    case "mode": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const value = ["public", "private"].includes(String(args[0]).toLowerCase()) ? String(args[0]).toLowerCase() : null;
      if (!value) return reply("MODE", `✧ Use *${prefix}mode public* or *${prefix}mode private*.`);
      botMode = value;
      return reply("MODE", value === "public" ? "✧ Mode: *PUBLIC* — everyone can play! 🌐" : "✧ Mode: *PRIVATE* — owner only. 🔒");
    }

    case "broadcast":
    case "bc": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const text = args.join(" ");
      if (!text) return reply("BROADCAST", `✧ Use *${prefix}broadcast <message>*.`);
      try {
        const chats = await sock.groupFetchAllParticipating();
        const ids = Object.keys(chats);
        for (const id of ids) {
          await sock.sendMessage(id, { text: styleMsg("BROADCAST", `✧ ${text}`) });
        }
        return reply("BROADCAST", `✧ Broadcast delivered to *${ids.length}* group(s)! 📢`);
      } catch (e) {
        return reply("BROADCAST FAILED", `✧ ${e.message}`);
      }
    }

    case "join": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const link = args[0];
      if (!link) return reply("JOIN", `✧ Use *${prefix}join <invite link>*.`);
      const code = link.split("chat.whatsapp.com/")[1]?.split(/[/?]/)[0];
      if (!code) return reply("JOIN", "✧ That invite link doesn't look valid, babe.");
      try {
        await sock.groupAcceptInvite(code);
        return reply("JOIN", "✧ Joined the group! Ready to slay~ ✨");
      } catch (e) {
        return reply("JOIN FAILED", `✧ ${e.message}`);
      }
    }

    case "leave": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling.");
      await reply("LEAVE", "✧ Bye-bye, darlings! Leaving now~ 👋");
      try {
        await sock.groupLeave(from);
      } catch (e) {
        // ignore
      }
      return;
    }

    case "block": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("BLOCK", `✧ Mention, reply, or use *${prefix}block <number>*.`);
      await sock.updateBlockStatus(targets[0], "block");
      return reply("BLOCK", "✧ Blocked! No more drama. 🚫");
    }

    case "unblock": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("UNBLOCK", `✧ Use *${prefix}unblock <number>*.`);
      await sock.updateBlockStatus(targets[0], "unblock");
      return reply("UNBLOCK", "✧ Unblocked, sweetie! ✨");
    }

    case "setbio": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      const bio = args.join(" ");
      if (!bio) return reply("SET BIO", `✧ Use *${prefix}setbio <text>*.`);
      await sock.updateProfileStatus(bio);
      return reply("SET BIO", "✧ My bio is freshly updated! 🎀");
    }

    case "restart": {
      if (!(msg.key.fromMe || isOwner(sender) || isOwner(msg.key.participantAlt || msg.key.remoteJidAlt || sender))) return reply("OWNER ONLY", "✧ Only my owner can touch that, sweetie. 🖤");
      await reply("RESTART", "✧ Touching up my gloss and restarting... ♻️");
      process.exit(0);
    }

    default:
      return;
  }
  } finally {
    if (command !== "restart") save();
  }
}

async function handleGroupParticipantsUpdate({ sock: rawSock, id, participants, action, author, authorPn }) {
  const sock = withPhoto(rawSock);
  const list = participants.map((p) => (typeof p === "string" ? { id: p } : p));

  // Antidemote: demote whoever demoted an admin, then restore the victim
  if (action === "demote" && antidemoteGroups.has(id) && author) {
    const metadata = await sock.groupMetadata(id);
    const culprit = findMember(metadata, author) || (authorPn && findMember(metadata, authorPn));
    const victims = list.map((p) => findMember(metadata, p.phoneNumber || p.id)).filter(Boolean);
    if (culprit && !isMe(sock, culprit) && !isOwnerMember(culprit) && culprit.admin !== "superadmin" && !victims.includes(culprit)) {
      await sock.groupParticipantsUpdate(id, [culprit.id], "demote");
      if (victims.length) await sock.groupParticipantsUpdate(id, victims.map((p) => p.id), "promote");
      await sock.sendMessage(id, {
        text: styleMsg("ANTIDEMOTE", `✧ @${num(culprit.id)} tried to demote an admin and has been demoted. 🛡️`),
        mentions: [culprit.id],
      });
    }
    return;
  }

  const settings = groupSettings.get(id);
  if (!settings) return;
  if (action === "add" ? !settings.welcome : action === "remove" ? !settings.goodbye || purging.has(id) : true) return;

  let groupName = id;
  try {
    groupName = (await sock.groupMetadata(id)).subject;
  } catch (e) {
    // fallback to group id
  }

  for (const p of list) {
    const participant = p.phoneNumber || p.id;
    const template = action === "add" ? settings.welcomeMsg : settings.goodbyeMsg;
    const text = template.replace(/{user}/g, `@${num(participant)}`).replace(/{group}/g, () => groupName);
    await sock.sendMessage(id, { text, mentions: [participant] }).catch(() => {});
  }
}

module.exports = { handleCommand, handleGroupParticipantsUpdate };
