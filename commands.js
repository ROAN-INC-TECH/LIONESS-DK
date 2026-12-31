// commands.js — all bot commands (group management & utilities)
const fs = require("fs");
const path = require("path");
const { buildMenu } = require("./menu");

const startTime = Date.now();
// Groups where antilink is enabled (in-memory: reset on restart)
const antilinkGroups = new Set();
// Bot mode: "public" (everyone) or "private" (owner only) — reset on restart
let botMode = "public";
// Warnings per group: key "groupId_userId" -> count
const warnings = new Map();
// Settings per group (welcome, goodbye, rules, antibadword...) — in-memory
const groupSettings = new Map();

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
  const admins = metadata.participants.filter((p) => p.admin).map((p) => p.id);
  return { metadata, admins };
}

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

async function handleCommand({ sock, msg, from, sender, isGroup, command, args, body }) {
  const reply = (title, bodyText) =>
    sock.sendMessage(from, { text: styleMsg(title, bodyText) }, { quoted: msg });
  const prefix = global.prefix;

  // ---- Antilink: checked on EVERY group message, even without prefix ----
  if (isGroup && antilinkGroups.has(from) && /chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(body)) {
    try {
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) {
        await sock.sendMessage(from, { delete: msg.key });
        await sock.groupParticipantsUpdate(from, [sender], "remove");
        await reply("ANTILINK", "✧ Group link detected, darling — member removed for safety! 🖤");
        return;
      }
    } catch (e) {
      // Bot probably isn't admin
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

  switch (command) {
    case "ping": {
      const start = Date.now();
      const sent = await sock.sendMessage(from, { text: styleMsg("PING", "✧ Checking my heartbeat for you... 🎀") }, { quoted: msg });
      const ms = Date.now() - start;
      return sock.sendMessage(from, { text: styleMsg("PONG", `✧ Speed: *${ms}ms* — smooth & fabulous! ✨`), edit: sent.key });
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
      const text = buildMenu({ botName: global.botName, prefix, owner: global.owner, ownerName: global.ownerName, runtime: runtime() });
      const imgPath = path.join(__dirname, "assets", "lioness.jpg");
      if (fs.existsSync(imgPath)) {
        return sock.sendMessage(from, { image: fs.readFileSync(imgPath), caption: text }, { quoted: msg });
      }
      return sock.sendMessage(from, { text }, { quoted: msg });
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

    case "antilink": {
      if (!isGroup) return reply("GROUP ONLY", "✧ This command only works inside groups, darling. 🌷");
      const { admins } = await getGroupInfo(sock, from);
      if (!admins.includes(sender)) return reply("ACCESS DENIED", "✧ Admins only, sweetie! 🖤");
      const action = args[0]?.toLowerCase();
      if (action === "on") {
        antilinkGroups.add(from);
        return reply("ANTILINK", "✧ Antilink is now *ON*. No sneaky links allowed! 🛡️");
      }
      if (action === "off") {
        antilinkGroups.delete(from);
        return reply("ANTILINK", "✧ Antilink is now *OFF* for this group. 🌷");
      }
      return reply("ANTILINK", `✧ Use *${prefix}antilink on* or *${prefix}antilink off*.`);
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
          `✧ Admins: *${admins.length}*\n` +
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
        const buffer =
          (await downloadQuotedOrDirectMedia(sock, msg, "imageMessage")) ||
          (await downloadQuotedOrDirectMedia(sock, msg, "videoMessage"));
        if (!buffer) return reply("STICKER", `✧ Send or reply to an image/video with *${prefix}sticker*.`);
        let sharp;
        try {
          sharp = require("sharp");
        } catch (e) {
          return reply("STICKER", "✧ Missing 'sharp' module. Run: *npm install sharp*");
        }
        const webp = await sharp(buffer)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp()
          .toBuffer();
        return sock.sendMessage(from, { sticker: webp }, { quoted: msg });
      } catch (e) {
        return reply("STICKER FAILED", `✧ Couldn't make that sticker, babe: ${e.message}`);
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
}

async function handleGroupParticipantsUpdate({ sock, id, participants, action }) {
  const settings = groupSettings.get(id);
  if (!settings) return;
  if (action !== "add" && action !== "remove") return;
  if (action === "add" && !settings.welcome) return;
  if (action === "remove" && !settings.goodbye) return;

  let groupName = id;
  try {
    groupName = (await sock.groupMetadata(id)).subject;
  } catch (e) {
    // fallback to group id
  }

  for (const participant of participants) {
    const template = action === "add" ? settings.welcomeMsg : settings.goodbyeMsg;
    const text = template.replace(/{user}/g, `@${participant.split("@")[0]}`).replace(/{group}/g, groupName);
    await sock.sendMessage(id, { text, mentions: [participant] }).catch(() => {});
  }
}

module.exports = { handleCommand, handleGroupParticipantsUpdate };
