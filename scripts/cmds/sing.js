const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");
const { performance } = require("perf_hooks");

module.exports = {
  config: {
    name: "sing",
    aliases: ["song"],
    version: "1.2",
    countDown: 5,
    role: 0,
    shortDescription: "البحث عن الأغاني وإرسالها",
    category: "music",
    guide: { ar: "{pn} <اسم الأغنية أو رابط يوتيوب>" }
  },

  onStart: async ({ api, event, args, usersData }) => {
    const start = performance.now();
    const sender = event.senderID;
    try {
      if (!args.length) {
        return api.sendMessage("اكتب اسم الأغنية أو رابطها بعد الأمر.", event.threadID, event.messageID);
      }

      const senderName = await usersData.getName(sender).catch(() => "مستخدم");
      api.setMessageReaction("⏳", event.messageID, () => {}, true);

      const input = args.join(" ");
      const match = input.match(/(?:v=|youtu\.be\/|\/)([0-9A-Za-z_-]{11})/);
      const videoID = match?.[1] || (await yts(input)).videos[0]?.videoId;

      if (!videoID) {
        api.setMessageReaction("❌", event.messageID, () => {}, true);
        return api.sendMessage("لم أعثر على الأغنية المطلوبة.", event.threadID, event.messageID);
      }

      const { data } = await axios.get(
        `https://youtube-downloader-api-three-orpin.vercel.app/ytb?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoID}`)}&type=mp3`
      );
      if (!data.mp3) throw new Error("لم يُرجع مصدر التحميل رابطًا صوتيًا.");

      const cacheDir = path.join(__dirname, "cache");
      fs.mkdirSync(cacheDir, { recursive: true });
      const tempFile = path.join(cacheDir, `${Date.now()}.mp3`);

      const response = await axios.get(data.mp3, { responseType: "stream" });
      await new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(tempFile);
        response.data.pipe(writer);
        writer.on("finish", resolve);
        writer.on("error", reject);
      });

      api.setMessageReaction("✅", event.messageID, () => {}, true);
      const elapsed = ((performance.now() - start) / 1000).toFixed(2);
      return api.sendMessage(
        {
          body: `🎀 ${senderName}\nتم تجهيز الأغنية بنجاح.\n⏱️ وقت المعالجة: ${elapsed} ثانية\n\nNAZUNA CHAN`,
          attachment: fs.createReadStream(tempFile)
        },
        event.threadID,
        () => { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); },
        event.messageID
      );
    } catch (error) {
      console.error("[SING ERROR]", error);
      api.setMessageReaction("❌", event.messageID, () => {}, true);
      return api.sendMessage("تعذر تجهيز الأغنية حاليًا. حاول مرة أخرى لاحقًا.", event.threadID, event.messageID);
    }
  }
};
