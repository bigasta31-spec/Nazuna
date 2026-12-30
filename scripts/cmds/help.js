const commandsAr = require("../../languages/commands.ar.json");
const categoriesAr = require("../../languages/categories.ar.json");
const { getPrefix } = global.utils;
const { commands, aliases } = global.GoatBot;

module.exports = {
  config: {
    name: "help",
    aliases: ["مساعدة", "اوامر"],
    version: "1.0",
    countDown: 3,
    role: 0,
    shortDescription: "عرض قائمة أوامر نازونا",
    longDescription: "عرض الأوامر المتاحة أو تفاصيل أمر محدد",
    category: "information",
    guide: { ar: "{pn} أو {pn} <اسم الأمر>" },
    priority: 1
  },

  onStart: async ({ message, args, event, role }) => {
    const prefix = getPrefix(event.threadID);

    if (!args?.length) {
      const categories = new Map();
      for (const [name, command] of commands) {
        if ((command.config.role || 0) > role) continue;
        const category = command.config.category || "uncategorized";
        if (!categories.has(category)) categories.set(category, []);
        categories.get(category).push(name);
      }

      let output = "╭───✦ NAZUNA CHAN ✦───╮\n";
      output += `│ البادئة: ${prefix}\n`;
      output += `│ عدد الأوامر: ${commands.size}\n`;
      output += "╰────────────────────╯\n\n";

      for (const category of [...categories.keys()].sort()) {
        const names = categories.get(category).sort();
        output += `╭─ ${categoriesAr[category.toLowerCase()] || category} ─╮\n`;
        for (const name of names) output += `│ ⭔ ${name}\n`;
        output += "╰────────────────────╯\n\n";
      }

      output += `للتفاصيل: ${prefix}help <اسم الأمر>\n`;
      return message.reply(output.trim());
    }

    const requested = args[0].toLowerCase();
    const canonical = aliases.get(requested) || requested;
    const command = commands.get(canonical);
    if (!command) return message.reply(`الأمر "${requested}" غير موجود.`);

    const config = command.config;
    const metadata = commandsAr[config.name] || {};
    const guide = (metadata.g || config.guide?.ar || "{pn}")
      .replace(/\{pn\}/g, `${prefix}${config.name}`)
      .replace(/\{p\}|\{prefix\}/g, prefix)
      .replace(/\{n\}/g, config.name);

    const response = [
      "╭───✦ تفاصيل الأمر ✦───╮",
      `│ الاسم: ${config.name}`,
      `│ الوصف: ${metadata.d || config.shortDescription || "لا يوجد وصف."}`,
      "├── طريقة الاستخدام",
      guide,
      `│ الصلاحية: ${(config.role || 0) === 0 ? "الجميع" : (config.role === 1 ? "مشرفو المجموعة" : "مقيّد")}`,
      "╰────────────────────╯",
      "NAZUNA CHAN"
    ].join("\n");

    return message.reply(response);
  }
};
