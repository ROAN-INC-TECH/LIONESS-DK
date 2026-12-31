// 𝙱𝙾𝚃 𝙽𝙰𝙼𝙴 : 𝙻𝙸𝙾𝙽𝙴𝚂𝚂 𝙳𝙺
// 𝙱𝙾𝚃 𝙳𝙴𝚅 : 𝙼𝚁 𝚁𝙾𝙰𝙽 • 𝙳𝙴𝙼𝙾𝙽 𝙺𝙸𝙽𝙶
// 𝙼𝚈 𝙽𝚄𝙼𝙱𝙴𝚁 : +237689301479


function buildMenu({ botName, prefix, owner, ownerName, runtime }) {
  const displayOwner = ownerName || '𝙼𝚁 𝚁𝙾𝙰𝙽';

  return (
    `˚‧º·˚ ₊˚‧º·˚ 🎀 *${botName}* 🎀 ˚‧º·˚ ₊˚‧º·˚\n` +
    `  ✦ *👑 𝙾𝚆𝙽𝙴𝚁: ${displayOwner}*\n` +
    `  ✦ *⏳ 𝚁𝚄𝙽𝚃𝙸𝙼𝙴: ${runtime}*\n` +
    `  ✦ *🌷 𝙿𝚁𝙴𝙵𝙸𝚇: ${prefix}*\n` +
    `· • — — — ✦ ⋅ 🎀 ⋅ ✦ — — — • ·\n\n` +
    `🌸 *GENERAL COMMANDS* 🌸\n` +
    `  ✧ *${prefix}menu / help*\n` +
    `  ✧ *${prefix}ping*\n` +
    `  ✧ *${prefix}alive*\n` +
    `  ✧ *${prefix}runtime*\n` +
    `  ✧ *${prefix}owner*\n` +
    `  ✧ *${prefix}repo*\n` +
    `  ✧ *${prefix}channel*\n` +
    `  ✧ *${prefix}follow*\n\n` +
    `🌷 *GROUP COMMANDS* 🌷\n` +
    `  ✧ *${prefix}tagall [texte]*\n` +
    `  ✧ *${prefix}hidetag [texte]*\n` +
    `  ✧ *${prefix}kick @membre / reply*\n` +
    `  ✧ *${prefix}add <numéro>*\n` +
    `  ✧ *${prefix}promote @membre / reply*\n` +
    `  ✧ *${prefix}demote @membre / reply*\n` +
    `  ✧ *${prefix}group open | close*\n` +
    `  ✧ *${prefix}antilink on | off*\n` +
    `  ✧ *${prefix}antibot on | off*\n` +
    `  ✧ *${prefix}link*\n` +
    `  ✧ *${prefix}revoke*\n` +
    `  ✧ *${prefix}setname <nom>*\n` +
    `  ✧ *${prefix}setdesc <description>*\n` +
    `  ✧ *${prefix}groupinfo*\n` +
    `  ✧ *${prefix}setppgroup (reply image)*\n` +
    `  ✧ *${prefix}poll Q | Opt1 | Opt2*\n` +
    `  ✧ *${prefix}delete (reply)*\n` +
    `  ✧ *${prefix}warn @membre [raison]*\n` +
    `  ✧ *${prefix}resetwarn @membre*\n` +
    `  ✧ *${prefix}warnings [@membre]*\n` +
    `  ✧ *${prefix}welcome on | off*\n` +
    `  ✧ *${prefix}goodbye on | off*\n` +
    `  ✧ *${prefix}setwelcome <texte>*\n` +
    `  ✧ *${prefix}setgoodbye <texte>*\n` +
    `  ✧ *${prefix}rules*\n` +
    `  ✧ *${prefix}setrules <texte>*\n` +
    `  ✧ *${prefix}badword add|remove|list|on|off*\n\n` +
    `✨ *UTILITIES* ✨\n` +
    `  ✧ *${prefix}sticker (reply image/vidéo)*\n` +
    `  ✧ *${prefix}toimg (reply sticker)*\n` +
    `  ✧ *${prefix}take Pack | Auteur*\n` +
    `  ✧ *${prefix}profile / pp [@membre]*\n` +
    `  ✧ *${prefix}calc <expression>*\n` +
    `  ✧ *${prefix}quote*\n` +
    `  ✧ *${prefix}joke*\n` +
    `  ✧ *${prefix}report <message>*\n\n` +
    `🖤 *OWNER COMMANDS* 🖤\n` +
    `  ✧ *${prefix}mode public | private*\n` +
    `  ✧ *${prefix}setprefix <symbole>*\n` +
    `  ✧ *${prefix}autoread on | off*\n` +
    `  ✧ *${prefix}autotyping on | off*\n` +
    `  ✧ *${prefix}update*\n` +
    `  ✧ *${prefix}broadcast <texte>*\n` +
    `  ✧ *${prefix}join <lien d'invitation>*\n` +
    `  ✧ *${prefix}leave*\n` +
    `  ✧ *${prefix}block @membre / reply / <numéro>*\n` +
    `  ✧ *${prefix}unblock @membre / reply / <numéro>*\n` +
    `  ✧ *${prefix}setbio <texte>*\n` +
    `  ✧ *${prefix}restart*\n` +
    `· • — — — ✦ ⋅ 🎀 ⋅ ✦ — — — • ·\n` +
    `  ✦ *𝙿𝙾𝚆𝙴𝚁𝙴𝙳 𝙱𝚈 𝙳𝙴𝙼𝙾𝙽 𝙺𝙸𝙽𝙶*`
  );
}

module.exports = { buildMenu };
