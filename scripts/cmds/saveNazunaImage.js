const AI = require("../../func/nazunaAI");

module.exports = {
  config: {
    name: "حفظ",
    version: "1.0.0",
    countDown: 5,
    role: 0,
    shortDescription: "حفظ صورة في مكتبة نازونا",
    longDescription: "يحفظ صورة بالرد عليها",
    category: "nazuna ai",
    guide: { ar: "{pn} (بالرد على صورة)" }
  },

  onStart: async ({ api, event, message }) => {
    if (!AI.isDeveloper(event.senderID || event.userID)) {
      return message.reply("هذا الأمر مخصص لمطور نازونا فقط.");
    }
    try {
      return await AI.saveImage(api, event, message);
    } catch (error) {
      console.error("[NAZUNA AI] Save image failed:", error.message);
      return message.reply("تعذر حفظ الصورة. تأكد أن الرابط متاح وأن الملف صورة.");
    }
  }
};
