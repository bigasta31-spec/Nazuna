const fs = require("fs");
const path = require("path");
const axios = require("axios");

module.exports = {
  config: {
    name: "box",
    aliases: ["box"],
    version: "1.1",
    countDown: 5,
    role: 1,
    shortDescription: "إدارة المجموعة",
    longDescription: "تغيير اسم المجموعة وإيموجيها وصورتها وإدارة المشرفين وعرض معلوماتها",
    category: "box chat",
    guide: {
      ar: "{pn} name <الاسم الجديد>\n{pn} emoji <الإيموجي>\n{pn} image (بالرد على صورة)\n{pn} add <منشن أو معرّف>\n{pn} del <منشن أو معرّف>\n{pn} info"
    }
  },

  onStart: async ({ api, event, args, message }) => {
    const action = (args[0] || "").toLowerCase();
    const value = args.slice(1).join(" ").trim();
    const threadID = event.threadID;

    const reply = (text) => message.reply(text);

    try {
      if (!action) {
        return reply(
          "╭───✦ إدارة المجموعة ✦───╮\n" +
          "│ box name <الاسم> — تغيير الاسم\n" +
          "│ box emoji <الإيموجي> — تغيير الإيموجي\n" +
          "│ box image — تغيير الصورة (بالرد على صورة)\n" +
          "│ box add <منشن/معرّف> — إضافة مشرف\n" +
          "│ box del <منشن/معرّف> — إزالة مشرف\n" +
          "│ box info — معلومات المجموعة\n" +
          "╰────────────────────╯"
        );
      }

      if (action === "name") {
        const title = value || event.messageReply?.body?.trim();
        if (!title) return reply("يرجى كتابة الاسم الجديد للمجموعة.");
        api.setTitle(title, threadID);
        return reply("تم إرسال طلب تغيير اسم المجموعة.");
      }

      if (action === "emoji") {
        const emoji = value || event.messageReply?.body?.trim();
        if (!emoji) return reply("يرجى كتابة الإيموجي الجديد.");
        api.changeThreadEmoji(emoji, threadID);
        return reply("تم إرسال طلب تغيير إيموجي المجموعة.");
      }

      if (action === "add" || action === "del") {
        const mentionedIDs = Object.keys(event.mentions || {});
        const targetIDs = mentionedIDs.length ? mentionedIDs : value.split(/[\s,]+/).filter(Boolean);
        if (!targetIDs.length) return reply("منشن العضو أو اكتب معرّفه بعد الأمر.");
        const isAdmin = action === "add";
        for (const uid of targetIDs) {
          api.changeAdminStatus(threadID, uid, isAdmin);
        }
        return reply(isAdmin ? "تمت إضافة المشرف بنجاح." : "تمت إزالة صلاحية الإشراف بنجاح.");
      }

      if (action === "image") {
        const attachment = event.messageReply?.attachments?.[0];
        if (event.type !== "message_reply" || !attachment?.url) {
          return reply("يجب الرد على رسالة تحتوي على صورة لتغيير صورة المجموعة.");
        }
        if (event.messageReply.attachments.length !== 1) {
          return reply("يرجى الرد على صورة واحدة فقط.");
        }

        const assetsDir = path.join(__dirname, "assets");
        fs.mkdirSync(assetsDir, { recursive: true });
        const ext = path.extname(new URL(attachment.url).pathname) || ".jpg";
        const tempFile = path.join(assetsDir, `group-image-${Date.now()}${ext}`);
        try {
          const response = await axios.get(attachment.url, { responseType: "arraybuffer" });
          fs.writeFileSync(tempFile, response.data);
          await new Promise((resolve, reject) => {
            api.changeGroupImage(fs.createReadStream(tempFile), threadID, (err) => {
              if (err) reject(err);
              else resolve();
            });
          });
          return reply("تم إرسال طلب تغيير صورة المجموعة.");
        } finally {
          if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
        }
      }

      if (action === "info") {
        const info = await api.getThreadInfo(threadID);
        if (!info) return reply("تعذر جلب معلومات المجموعة.");
        const members = info.participantIDs || [];
        const admins = (info.adminIDs || []).map(item => typeof item === "string" ? item : item.id).filter(Boolean);
        const users = info.userInfo || [];
        const maleCount = users.filter(user => user.gender === "MALE").length;
        const femaleCount = users.filter(user => user.gender === "FEMALE").length;
        const adminNames = admins.map(id => {
          const user = users.find(item => String(item.id) === String(id));
          return user?.name || id;
        });

        let attachment;
        let tempFile;
        if (info.imageSrc) {
          try {
            const response = await axios.get(info.imageSrc, { responseType: "arraybuffer" });
            tempFile = path.join(__dirname, "assets", `group-info-${Date.now()}.jpg`);
            fs.mkdirSync(path.dirname(tempFile), { recursive: true });
            fs.writeFileSync(tempFile, response.data);
            attachment = fs.createReadStream(tempFile);
          } catch (err) {
            console.error("[BOX IMAGE]", err.message);
          }
        }

        const body = [
          "╭───✦ معلومات المجموعة ✦───╮",
          `│ الاسم: ${info.threadName || "غير محدد"}`,
          `│ المعرّف: ${info.threadID || threadID}`,
          `│ عدد الأعضاء: ${members.length}`,
          `│ عدد المشرفين: ${admins.length}`,
          `│ عدد الذكور: ${maleCount}`,
          `│ عدد الإناث: ${femaleCount}`,
          `│ الإيموجي: ${info.emoji || "غير محدد"}`,
          `│ الموافقة على الأعضاء: ${info.approvalMode ? "مفعّلة" : "معطّلة"}`,
          `│ عدد الرسائل: ${info.messageCount ?? "غير متاح"}`,
          "├── قائمة المشرفين",
          ...(adminNames.length ? adminNames.map((name, i) => `│ ${i + 1}. ${name}`) : ["│ لا توجد بيانات"]),
          "╰────────────────────╯",
          "NAZUNA CHAN"
        ].join("\n");

        return api.sendMessage(
          attachment ? { body, attachment } : body,
          threadID,
          () => { if (tempFile && fs.existsSync(tempFile)) fs.unlinkSync(tempFile); },
          event.messageID
        );
      }

      return reply("الأمر الفرعي غير معروف. اكتب !box لعرض طريقة الاستخدام.");
    } catch (error) {
      console.error("[BOX ERROR]", error);
      return reply(`حدث خطأ أثناء تنفيذ الأمر: ${error.message || error}`);
    }
  }
};
