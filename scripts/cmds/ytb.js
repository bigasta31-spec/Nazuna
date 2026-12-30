const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "ytb",
    aliases: ["yt"],
    version: "2.5",
    countDown: 10,
    role: 0,
    shortDescription: "البحث عن فيديوهات يوتيوب وتحميلها",
    longDescription: "البحث عن فيديوهات يوتيوب أو تحميل الصوت والفيديو من رابط مباشر",
    category: "music",
    guide: { ar: "{pn} -a <اسم أو رابط> للصوت\n{pn} -v <اسم أو رابط> للفيديو" }
  },

  onStart: async ({ api, args, event, message }) => {
    const isAudio = args[0] === "-a";
    const isVideo = args[0] === "-v";
    if (!isAudio && !isVideo) {
      return message.reply("حدد نوع الملف:\n- -a لتحميل الصوت\n- -v لتحميل الفيديو");
    }

    const input = args.slice(1).join(" ").trim();
    if (!input) return message.reply("اكتب اسم الفيديو أو رابطه بعد الخيار.");

    const apiBaseUrl = await getYtbApi();
    if (!apiBaseUrl) return message.reply("تعذر الوصول إلى خدمة التحميل حاليًا.");

    const ytRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/i;
    if (ytRegex.test(input)) {
      return handleDownload(api, event, apiBaseUrl, input, isAudio);
    }

    try {
      const search = await yts(input);
      const results = search.videos.slice(0, 6);
      if (!results.length) return message.reply("لم أعثر على نتائج مطابقة.");

      let body = "🔎 نتائج البحث في يوتيوب:\n\n";
      results.forEach((video, index) => {
        body += `${index + 1}. ${video.title}\n⏱️ ${video.timestamp} | 👤 ${video.author.name}\n\n`;
      });
      body += "ردّ برقم النتيجة لتحميلها.";

      const attachments = [];
      const tempThumbs = [];
      const cacheDir = path.join(__dirname, "cache");
      fs.mkdirSync(cacheDir, { recursive: true });

      for (let i = 0; i < results.length; i++) {
        const thumbPath = path.join(cacheDir, `ytb_thumb_${Date.now()}_${i}.jpg`);
        try {
          const image = await axios.get(results[i].thumbnail, { responseType: "arraybuffer" });
          fs.writeFileSync(thumbPath, image.data);
          attachments.push(fs.createReadStream(thumbPath));
          tempThumbs.push(thumbPath);
        } catch (error) {
          console.error("[YTB THUMB]", error.message);
        }
      }

      return api.sendMessage(
        { body, attachment: attachments },
        event.threadID,
        (error, info) => {
          if (error || !info?.messageID) {
            for (const file of tempThumbs) { try { fs.unlinkSync(file); } catch {} }
            return;
          }
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "ytb",
            messageID: info.messageID,
            author: event.senderID,
            results,
            isAudio,
            tempThumbs
          });
        },
        event.messageID
      );
    } catch (error) {
      console.error("[YTB SEARCH]", error);
      return message.reply("حدث خطأ أثناء البحث في يوتيوب.");
    }
  },

  onReply: async ({ event, api, Reply, message }) => {
    const { results, isAudio, messageID, tempThumbs, author } = Reply;
    const choice = Number.parseInt(event.body, 10);
    if (!Number.isInteger(choice) || choice < 1 || choice > results.length) {
      return message.reply("اختيار غير صالح. أرسل رقمًا من القائمة.");
    }

    if (messageID) api.unsendMessage(messageID);
    for (const file of tempThumbs || []) { try { fs.unlinkSync(file); } catch {} }

    const apiBaseUrl = await getYtbApi();
    if (!apiBaseUrl) return message.reply("تعذر الوصول إلى خدمة التحميل حاليًا.");
    return handleDownload(api, event, apiBaseUrl, results[choice - 1].url, isAudio, author);
  }
};

async function getYtbApi() {
  try {
    const { data } = await axios.get(
      "https://raw.githubusercontent.com/romeoislamrasel/romeobot/refs/heads/main/api.json"
    );
    return data.ytb || null;
  } catch (error) {
    console.error("[YTB API URL]", error.message);
    return null;
  }
}

async function handleDownload(api, event, apiBaseUrl, videoUrl, isAudio, senderID) {
  let filePath;
  try {
    api.setMessageReaction("⏳", event.messageID, () => {}, true);
    const { data } = await axios.get(`${apiBaseUrl}/ytb?url=${encodeURIComponent(videoUrl)}`);
    const link = isAudio ? data.mp3 : data.mp4;
    if (!link) throw new Error("رابط الملف غير متوفر.");

    const ext = isAudio ? "mp3" : "mp4";
    const cacheDir = path.join(__dirname, "cache");
    fs.mkdirSync(cacheDir, { recursive: true });
    filePath = path.join(cacheDir, `ytb_${Date.now()}.${ext}`);

    const response = await axios.get(link, { responseType: "stream" });
    await new Promise((resolve, reject) => {
      const writer = fs.createWriteStream(filePath);
      response.data.pipe(writer);
      writer.on("finish", resolve);
      writer.on("error", reject);
    });

    api.setMessageReaction("✅", event.messageID, () => {}, true);
    return api.sendMessage(
      {
        body: `🎬 ${data.title || "ملف من يوتيوب"}\n👤 ${data.author || "غير معروف"}\n📥 تم تجهيز ${isAudio ? "الصوت" : "الفيديو"} بنجاح.\nNAZUNA CHAN`,
        attachment: fs.createReadStream(filePath)
      },
      event.threadID,
      () => { if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath); },
      event.messageID
    );
  } catch (error) {
    console.error("[YTB DOWNLOAD]", error);
    api.setMessageReaction("❌", event.messageID, () => {}, true);
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return api.sendMessage("فشل تحميل الملف. حاول مرة أخرى لاحقًا.", event.threadID, event.messageID);
  }
}
