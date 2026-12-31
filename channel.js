// channel.js — carte "transféré depuis la chaîne" + suivi de la chaîne
const CODE = "0029VbCkN8R1dAw7B9WZo23U";
const LINK = `https://whatsapp.com/channel/${CODE}`;
let cache = null;

async function getChannel(sock) {
  if (cache) return cache;
  try {
    const meta = await sock.newsletterMetadata("invite", CODE);
    if (!meta?.id) return null;
    const name = meta.name || meta.thread_metadata?.name?.text || global.botName;
    cache = { jid: meta.id, name };
  } catch (e) {
    console.log("Channel error:", e.message);
  }
  return cache;
}

// À passer dans "contextInfo" d'un message
async function channelContext(sock) {
  const ch = await getChannel(sock);
  if (!ch) return {};
  return {
    isForwarded: true,
    forwardingScore: 999,
    forwardedNewsletterMessageInfo: {
      newsletterJid: ch.jid,
      newsletterName: ch.name,
      serverMessageId: 1,
    },
  };
}

module.exports = { LINK, getChannel, channelContext };
