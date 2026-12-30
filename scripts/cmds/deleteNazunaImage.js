const AI = require("../../func/nazunaAI");

module.exports = {
  config: {
    name: "حذف",
    aliases: ["delete"],
    version: "1.0.0",
    countDown: 3,
    role: 0,
    shortDescription: "حذف صورة من مكتبة نازونا",
    longDescription: "يحذف صورة محفوظة باستخدام رقمها",
    category: "nazuna ai",
    guide: { ar: "{pn} صورة <الرقم>" }
  },

  onStart: async ({ event, args, message }) => {
    if (!AI.isDeveloper(event.senderID || event.userID)) {
      return message.reply("هذا الأمر مخصص لمطور نازونا فقط.");
    }
    if (String(args[0] || "").toLowerCase() !== "صورة" || !/^\\d+$/.test(String(args[1] || ""))) {
      return message.reply("الاستخدام: !حذف صورة <الرقم>");
    }
    const deleted = await AI.deleteImage(args[1]);
    return message.reply(deleted ? `تم حذف الصورة رقم ${args[1]} من مكتبة نازونا.` : "لم أجد صورة بهذا الرقم.");
  }
};
