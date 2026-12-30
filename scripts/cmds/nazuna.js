const AI = require("../../func/nazunaAI");

module.exports = {
  config: {
    name: "Nazuna",
    aliases: ["nazk", "نازونا"],
    version: "2.0.0",
    countDown: 3,
    role: 0,
    shortDescription: "تشغيل وإيقاف نازونا AI",
    longDescription: "إدارة نازونا AI في المجموعة الحالية",
    category: "nazuna ai",
    guide: { ar: "{pn} on | off | status" }
  },

  onLoad: async ({ api }) => {
    AI.startAutonomous(api);
    console.log(`[NAZUNA AI] Loaded with model ${AI.MODEL}`);
  },

  onStart: async ({ api, event, args, message }) => {
    if (!AI.isDeveloper(event.senderID || event.userID)) {
      return message.reply("هذا الأمر مخصص لمطور نازونا فقط.");
    }
    const action = String(args[0] || "").toLowerCase();
    const threadID = String(event.threadID);
    if (action === "on") {
      AI.setEnabled(threadID, true);
      try {
        const info = await api.getThreadInfo(threadID);
        AI.updateGroupName(threadID, info?.threadName || "");
      } catch {}
      return message.reply(
        "╭─✦ NAZUNA AI ✦─╮\n" +
        "تم تشغيل نازونا في هذه المجموعة! 🌙\n" +
        "ستحفظ نازونا سياق المحادثة وأسماء الأعضاء وذكريات المجموعة لتحسين الردود.\n" +
        "يمكن للمجموعة إيقاف ذلك عبر المطور فقط: !Nazuna off\n" +
        "╰──────────────╯"
      );
    }
    if (action === "off") {
      AI.setEnabled(threadID, false);
      return message.reply("تم إيقاف نازونا AI في هذه المجموعة. 💜");
    }
    if (action === "status") {
      const state = AI.status(threadID);
      return message.reply(
        "╭─✦ NAZUNA STATUS ✦─╮\n" +
        `الحالة: ${state.enabled ? "تعمل" : "متوقفة"}\n` +
        `الموديل: ${state.model}\n` +
        `مفتاح Gemini: ${state.apiKeyConfigured ? "موجود" : "لم تتم إضافته بعد"}\n` +
        `صور المكتبة: ${state.imageCount}\n` +
        "╰────────────────╯"
      );
    }
    return message.reply("الاستخدام:\n!Nazuna on\n!Nazuna off\n!Nazuna status");
  },

  onChat: async ({ api, event, prefix }) => {
    return async () => {
      if (!event.isGroup || !event.threadID) return;
      const threadID = String(event.threadID);
      if (!AI.enabled(threadID)) return;
      const senderID = String(event.senderID || event.userID || "");
      if (!senderID || senderID === AI.getBotID(api)) return;
      const body = String(event.body || "").trim();
      if (prefix && body.toLowerCase().startsWith(String(prefix).toLowerCase())) return;

      await AI.processIncoming(api, event);
    };
  }
};
