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
    `  ✧ *${prefix}tagall [text]*\n` +
    `  ✧ *${prefix}hidetag [text]*\n` +
    `  ✧ *${prefix}kick @member / reply*\n` +
    `  ✧ *${prefix}add <number>*\n` +
    `  ✧ *${prefix}promote @member / reply*\n` +
    `  ✧ *${prefix}demote @member / reply*\n` +
    `  ✧ *${prefix}group open | close*\n` +
    `  ✧ *${prefix}antilink on | off*\n` +
    `  ✧ *${prefix}antibot on | off*\n` +
    `  ✧ *${prefix}antispam on | off*\n` +
    `  ✧ *${prefix}antipurge on | off*\n` +
    `  ✧ *${prefix}antidemote on | off*\n` +
    `  ✧ *${prefix}kickall*\n` +
    `  ✧ *${prefix}oneshot*\n` +
    `  ✧ *${prefix}promoteall*\n` +
    `  ✧ *${prefix}demoteall*\n` +
    `  ✧ *${prefix}link*\n` +
    `  ✧ *${prefix}revoke*\n` +
    `  ✧ *${prefix}setname <name>*\n` +
    `  ✧ *${prefix}setdesc <description>*\n` +
    `  ✧ *${prefix}groupinfo*\n` +
    `  ✧ *${prefix}setppgroup (reply image)*\n` +
    `  ✧ *${prefix}poll Q | Opt1 | Opt2*\n` +
    `  ✧ *${prefix}delete (reply)*\n` +
    `  ✧ *${prefix}warn @member [reason]*\n` +
    `  ✧ *${prefix}resetwarn @member*\n` +
    `  ✧ *${prefix}warnings [@member]*\n` +
    `  ✧ *${prefix}welcome on | off*\n` +
    `  ✧ *${prefix}goodbye on | off*\n` +
    `  ✧ *${prefix}setwelcome <text>*\n` +
    `  ✧ *${prefix}setgoodbye <text>*\n` +
    `  ✧ *${prefix}rules*\n` +
    `  ✧ *${prefix}setrules <text>*\n` +
    `  ✧ *${prefix}badword add|remove|list|on|off*\n\n` +
    `✨ *UTILITIES* ✨\n` +
    `  ✧ *${prefix}sticker (reply image/video)*\n` +
    `  ✧ *${prefix}toimg (reply sticker)*\n` +
    `  ✧ *${prefix}take Pack | Author*\n` +
    `  ✧ *${prefix}profile / pp [@member]*\n` +
    `  ✧ *${prefix}calc <expression>*\n` +
    `  ✧ *${prefix}quote*\n` +
    `  ✧ *${prefix}joke*\n` +
    `  ✧ *${prefix}report <message>*\n\n` +
    `🖤 *OWNER COMMANDS* 🖤\n` +
    `  ✧ *${prefix}mode public | private*\n` +
    `  ✧ *${prefix}setprefix <symbol>*\n` +
    `  ✧ *${prefix}autoread on | off*\n` +
    `  ✧ *${prefix}autotyping on | off*\n` +
    `  ✧ *${prefix}update*\n` +
    `  ✧ *${prefix}broadcast <text>*\n` +
    `  ✧ *${prefix}join <invite link>*\n` +
    `  ✧ *${prefix}leave*\n` +
    `  ✧ *${prefix}block @member / reply / <number>*\n` +
    `  ✧ *${prefix}unblock @member / reply / <number>*\n` +
    `  ✧ *${prefix}setbio <text>*\n` +
    `  ✧ *${prefix}restart*\n` +
    `· • — — — ✦ ⋅ 🎀 ⋅ ✦ — — — • ·\n` +
    `  ✦ *𝙿𝙾𝚆𝙴𝚁𝙴𝙳 𝙱𝚈 𝙳𝙴𝙼𝙾𝙽 𝙺𝙸𝙽𝙶*`
  );
}

module.exports = { buildMenu };
