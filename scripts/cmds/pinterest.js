const axios = require("axios");

module.exports = {
  config: {
    name: "pintrest",
    aliases: ["pinterest", "pin2"],
    version: "2.3",
    countDown: 10,
    role: 0,
    shortDescription: "البحث عن الصور في Pinterest",
    category: "image",
    guide: { ar: "{pn} <كلمة البحث> | <عدد الصور حتى 10>" }
  },

  onStart: async ({ message, args, event, api }) => {
    const inputText = args.join(" ").trim();
    if (!inputText) {
      return message.reply("اكتب كلمة البحث. مثال:\n!pintrest anime | 5");
    }

    const parts = inputText.split("|");
    const search = parts[0].trim();
    const requestedLimit = parts[1] ? Number.parseInt(parts[1].trim(), 10) : 5;
    const limit = Number.isInteger(requestedLimit) ? requestedLimit : 5;

    if (limit < 1 || limit > 10) {
      return message.reply("عدد الصور يجب أن يكون بين 1 و10.");
    }

    try {
      api.setMessageReaction("⏳", event.messageID, () => {}, true);
      const apiUrl = `https://aminul-rest-api-three.vercel.app/image/pinterest?search=${encodeURIComponent(search)}&limit=${limit}`;
      const response = await axios.get(apiUrl);
      const images = response.data?.data?.images;

      if (!response.data?.status || !Array.isArray(images) || images.length === 0) {
        api.setMessageReaction("❌", event.messageID, () => {}, true);
        return message.reply("لم أعثر على صور لهذه الكلمات.");
      }

      const attachments = [];
      for (const imageUrl of images) {
        try {
          const image = await axios.get(imageUrl, { responseType: "stream" });
          attachments.push(image.data);
        } catch (error) {
          console.error("[PINTREST IMAGE]", error.message);
        }
      }

      if (!attachments.length) {
        api.setMessageReaction("❌", event.messageID, () => {}, true);
        return message.reply("تعذر تحميل الصور من النتائج.");
      }

      api.setMessageReaction("✅", event.messageID, () => {}, true);
      return message.reply({
        body: `🎀 نتائج Pinterest عن: ${search}\nعدد الصور: ${attachments.length}\n\nNAZUNA CHAN`,
        attachment: attachments
      });
    } catch (error) {
      api.setMessageReaction("❌", event.messageID, () => {}, true);
      console.error("[PINTREST ERROR]", error);
      return message.reply("حدث خطأ أثناء البحث عن الصور. حاول لاحقًا.");
    }
  }
};
