const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const FAILURE_TEXT = "عـفـوا لـم أفـهـم رسـالـتـك جـيـدا هـلا أعـدت صـيـاغتـها 😼💔";
const RETRY_DELAYS = [2000, 4000, 8000];
const MAX_CONTEXT = 16;
const MAX_FACTS = 20;
const MAX_MEMBERS = 500;
const IMAGE_CATEGORIES = ["happy", "sad", "playful", "surprised", "calm", "romantic", "other"];
const activeReplies = new Set();

function dataDir() {
  const dir = process.env.NAZUNA_DATA_DIR || path.join(process.cwd(), "data", "nazuna-ai");
  fs.ensureDirSync(dir);
  fs.ensureDirSync(path.join(dir, "images"));
  return dir;
}
const dbPath = () => path.join(dataDir(), "memory.json");

function defaultDB() {
  return {
    version: 1,
    core: {
      persona: "Nazuna-chan: a fictional, playful, cheeky, spontaneous, night-loving anime-inspired character. She is clearly an AI assistant, not a human or actually conscious.",
      developerNickname: "مامي"
    },
    enabledThreads: {},
    groups: {},
    imageLibrary: [],
    nextImageId: 1,
    lastImageByThread: {},
    lastAutoByThread: {}
  };
}
function readDB() {
  try {
    const db = fs.readJsonSync(dbPath());
    return { ...defaultDB(), ...db, core: { ...defaultDB().core, ...(db.core || {}) } };
  } catch {
    const db = defaultDB();
    writeDB(db);
    return db;
  }
}
function writeDB(db) {
  fs.writeJsonSync(dbPath(), db, { spaces: 2 });
}
function groupState(db, threadID) {
  if (!db.groups[threadID]) {
    db.groups[threadID] = { groupName: "", members: {}, messages: [], facts: [], lastActivity: 0 };
  }
  return db.groups[threadID];
}
function developerUID() {
  return String(process.env.NAZUNA_DEVELOPER_UID || global.GoatBot?.config?.nazunaAI?.developerUID || "").trim();
}
function isDeveloper(senderID) {
  const uid = developerUID();
  return !!uid && String(senderID) === uid;
}
function getBotID(api) {
  try { return String(api.getCurrentUserID()); } catch { return ""; }
}
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
function extractText(data) {
  return (data?.candidates?.[0]?.content?.parts || [])
    .filter(part => typeof part.text === "string")
    .map(part => part.text)
    .join("\n").trim();
}
function parseJSON(text) {
  const cleaned = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch {}
  }
  return null;
}
async function gemini(parts, systemInstruction) {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0.85, maxOutputTokens: 1200, responseMimeType: "application/json" }
  };
  let lastError;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      const response = await axios.post(url, payload, {
        params: { key: apiKey },
        timeout: 45000,
        headers: { "Content-Type": "application/json" }
      });
      const text = extractText(response.data);
      const parsed = parseJSON(text);
      if (!parsed) throw new Error("Gemini returned invalid JSON");
      return parsed;
    } catch (error) {
      lastError = error;
      const status = error.response?.status;
      const permanent = [400, 401, 403, 404].includes(status);
      if (permanent || attempt >= RETRY_DELAYS.length) break;
      await sleep(RETRY_DELAYS[attempt]);
    }
  }
  throw lastError || new Error("Gemini request failed");
}
function buildSystem(db, group, userID, userName, autonomous = false) {
  const members = Object.values(group.members || {}).slice(-80)
    .map(m => `${m.name || "عضو"} (${m.id})`).join("، ");
  const facts = (group.facts || []).slice(-MAX_FACTS).join("\n");
  const history = (group.messages || []).slice(-MAX_CONTEXT)
    .map(m => `${m.name || m.userID}: ${m.text}`).join("\n");
  return [
    "أنت نازونا تشان، شخصية خيالية مرحة ومشاكسة وعفوية ومحبة للأجواء الليلية، مستوحاة بشكل عام من سمات شخصية أنمي دون نسخ حواراتها.",
    "تحدث باللهجة واللغة التي يستخدمها العضو، وبدّل تلقائيا بين العربية ولهجاتها والإنجليزية والفرنسية.",
    "استخدمي إيموجيات لطيفة باعتدال، واجعلي الرد طبيعيًا ومناسبًا لسياق المجموعة.",
    `معرّف المطور: ${developerUID() || "غير مضبوط بعد"}. إذا كان المتحدث الحالي هو المطور نفسه، فنادِيه «${db.core.developerNickname || "مامي"}» فقط. لا تستخدمي هذا اللقب مع بقية الأعضاء.`,
    "لا تدّعي أنك إنسانة أو أنك واعية فعليًا. إذا سُئلت مباشرة فقولي بوضوح إنك ذكاء اصطناعي تؤدي شخصية نازونا الخيالية، ويمكنك المزاح حول ذلك.",
    "لا تختلقي معلومات عن الأعضاء أو المجموعة. احترمي الجميع ولا تستخدمي إهانات جارحة أو محتوى جنسي.",
    "استخدمي الذاكرة العامة للشخصية والذاكرة الخاصة بهذه المجموعة فقط. لا تنقلي أسرار أو تفاصيل أعضاء مجموعة إلى مجموعة أخرى.",
    `اسم المجموعة: ${group.groupName || "غير معروف"}.`,
    `المتحدث الحالي: ${userName || "عضو"}، المعرّف: ${userID}.`,
    `الأعضاء المعروفون في هذه المجموعة: ${members || "لا توجد أسماء محفوظة بعد"}.`,
    `ذكريات المجموعة المهمة:\n${facts || "لا توجد ذكريات طويلة محفوظة بعد"}.`,
    `سياق الرسائل الأخيرة:\n${history || "لا يوجد سياق سابق"}.`,
    autonomous
      ? "أنتِ ستفتحين موضوعًا من نفسك الآن. اكتبي جملة قصيرة ملائمة لما كان يدور في المجموعة، ولا تكرري موضوعًا سابقًا. إذا لم يوجد موضوع طبيعي، اكتبي SKIP في reply."
      : "أجيبي عن رسالة العضو الحالية بوضوح واختصار مناسبين للمحادثة.",
    "أعيدي JSON صالحًا فقط بالمفاتيح: reply (نص الرد)، memoryFacts (مصفوفة من حقائق غير حساسة ومفيدة على المدى الطويل تخص هذه المجموعة فقط)، mood (واحدة من happy,sad,playful,surprised,calm,romantic,other)، topic (موضوع مختصر). لا تحفظي بيانات حساسة أو كلمات مرور أو معلومات خاصة."
  ].join("\n\n");
}
function normalizeMood(mood) {
  return IMAGE_CATEGORIES.includes(mood) ? mood : "other";
}
async function imagePartFromUrl(url) {
  if (!url) return null;
  const response = await axios.get(url, { responseType: "arraybuffer", timeout: 20000, maxContentLength: 5 * 1024 * 1024 });
  const contentType = response.headers["content-type"] || "image/jpeg";
  if (!contentType.startsWith("image/")) return null;
  return { inline_data: { mime_type: contentType, data: Buffer.from(response.data).toString("base64") } };
}
async function classifyImage(filePath) {
  try {
    const buffer = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const result = await gemini([
      { text: "صنّف التعبير أو الموقف الظاهر في الصورة. أعد JSON فقط: {\"category\":\"happy|sad|playful|surprised|calm|romantic|other\"}. لا تستنتج هوية أو صفات حساسة." },
      { inline_data: { mime_type: mime, data: buffer.toString("base64") } }
    ], "أنت مصنف صور. صنف المشهد الظاهر فقط، دون تخمين هوية الأشخاص.");
    return normalizeMood(result.category);
  } catch {
    return "other";
  }
}
async function sendLibraryImage(api, threadID, mood) {
  const db = readDB();
  if (!db.imageLibrary.length) return false;
  const matching = db.imageLibrary.filter(item => item.category === normalizeMood(mood));
  const candidates = (matching.length ? matching : db.imageLibrary)
    .filter(item => String(item.id) !== String(db.lastImageByThread[threadID]));
  const pool = candidates.length ? candidates : db.imageLibrary;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  if (!chosen || !await fs.pathExists(chosen.path)) return false;
  await new Promise((resolve, reject) => {
    api.sendMessage({ attachment: fs.createReadStream(chosen.path) }, threadID, err => err ? reject(err) : resolve());
  });
  db.lastImageByThread[threadID] = chosen.id;
  writeDB(db);
  return true;
}
function addMessage(db, threadID, event, userName) {
  const group = groupState(db, String(threadID));
  const userID = String(event.senderID || event.userID || event.author || "");
  const text = String(event.body || "").trim().slice(0, 1500);
  if (userID) {
    group.members[userID] = { id: userID, name: userName || group.members[userID]?.name || userID, lastSeen: Date.now() };
    const ids = Object.keys(group.members);
    if (ids.length > MAX_MEMBERS) delete group.members[ids[0]];
  }
  if (text) {
    group.messages.push({ userID, name: userName || userID, text, at: Date.now() });
    group.messages = group.messages.slice(-MAX_CONTEXT);
  }
  group.lastActivity = Date.now();
  writeDB(db);
}
function saveFacts(group, facts) {
  if (!Array.isArray(facts)) return;
  for (const fact of facts) {
    const value = String(fact || "").trim().slice(0, 240);
    if (value && value.length > 4 && !group.facts.includes(value)) group.facts.push(value);
  }
  group.facts = group.facts.slice(-MAX_FACTS);
}
function isAddressed(event, botID) {
  const body = String(event.body || "").trim();
  if (/^(nazuna|nazk|نازونا|نازي|نن|تشان)(?=$|[\s،,.!?؟:])/i.test(body)) return true;
  const reply = event.messageReply;
  return !!(reply && botID && String(reply.senderID || reply.userID || "") === String(botID));
}
function isImageAttachment(attachment) {
  return attachment && (attachment.type === "photo" || attachment.type === "image" || /\.(png|jpe?g|webp)(?:[?#]|$)/i.test(attachment.url || ""));
}
async function answer(api, event, userName, autonomous = false) {
  const threadID = String(event.threadID);
  const db = readDB();
  const group = groupState(db, threadID);
  const userID = String(event.senderID || event.userID || "");
  const parts = [];
  const body = String(event.body || "").trim();
  parts.push({ text: autonomous ? "ابدئي موضوعًا مناسبًا للمجموعة الآن." : (body || "ردّي على رسالتي التي اقتبسها العضو.") });
  if (!autonomous) {
    const attachment = (event.attachments || []).find(isImageAttachment);
    if (attachment?.url) {
      try {
        const imagePart = await imagePartFromUrl(attachment.url);
        if (imagePart) parts.push({ text: "حللي الصورة المرفقة في سياق الرسالة، دون استنتاج معلومات حساسة." }, imagePart);
      } catch (error) {
        console.warn("[NAZUNA AI] Could not read incoming image:", error.message);
      }
    }
  }
  const result = await gemini(parts, buildSystem(db, group, userID, userName, autonomous));
  const reply = String(result.reply || "").trim();
  if (!reply || /^SKIP$/i.test(reply)) return null;
  saveFacts(group, result.memoryFacts);
  writeDB(db);
  return { reply, mood: normalizeMood(result.mood) };
}
async function sendReply(api, threadID, result) {
  await new Promise((resolve, reject) => {
    api.sendMessage(result.reply, threadID, err => err ? reject(err) : resolve());
  });
  try { await sendLibraryImage(api, threadID, result.mood); }
  catch (error) { console.error("[NAZUNA AI] Image send failed:", error.message); }
}
function getUserName(event) {
  return String(event.senderName || event.userName || event.name || event.senderID || event.userID || "عضو");
}
function getImageLibrary() {
  return readDB().imageLibrary;
}
async function saveImage(api, event, message) {
  const reply = event.messageReply;
  const attachment = (reply?.attachments || []).find(isImageAttachment);
  if (!reply || !attachment?.url) return message.reply("يجب أن تردّي على رسالة تحتوي على صورة باستخدام !حفظ.");
  const response = await axios.get(attachment.url, { responseType: "arraybuffer", timeout: 30000, maxContentLength: 10 * 1024 * 1024 });
  const contentType = response.headers["content-type"] || "image/jpeg";
  if (!contentType.startsWith("image/")) return message.reply("الملف المرفق ليس صورة صالحة.");
  const ext = contentType.includes("png") ? ".png" : contentType.includes("webp") ? ".webp" : ".jpg";
  const db = readDB();
  const id = db.nextImageId++;
  const filePath = path.join(dataDir(), "images", `${id}${ext}`);
  await fs.writeFile(filePath, response.data);
  const category = await classifyImage(filePath);
  db.imageLibrary.push({ id, path: filePath, category, savedAt: Date.now() });
  writeDB(db);
  return message.reply(`تم حفظ الصورة رقم ${id} وتصنيفها: ${category}.`);
}
async function deleteImage(id) {
  const db = readDB();
  const index = db.imageLibrary.findIndex(item => String(item.id) === String(id));
  if (index < 0) return false;
  const [item] = db.imageLibrary.splice(index, 1);
  try { await fs.remove(item.path); } catch {}
  writeDB(db);
  return true;
}
function enabled(threadID) {
  const db = readDB();
  return !!db.enabledThreads[String(threadID)];
}
function setEnabled(threadID, value) {
  const db = readDB();
  db.enabledThreads[String(threadID)] = !!value;
  groupState(db, String(threadID));
  writeDB(db);
}
function updateGroupName(threadID, name) {
  const db = readDB();
  groupState(db, String(threadID)).groupName = String(name || "").slice(0, 150);
  writeDB(db);
}
function startAutonomous(api) {
  if (global.__nazunaAutonomousTimer) clearInterval(global.__nazunaAutonomousTimer);
  global.__nazunaAutonomousTimer = setInterval(async () => {
    const db = readDB();
    const now = Date.now();
    for (const [threadID, group] of Object.entries(db.groups)) {
      if (!db.enabledThreads[threadID]) continue;
      const recent = (group.messages || []).filter(m => now - m.at <= 10 * 60 * 1000);
      if (recent.length < 4 || now - (group.lastActivity || 0) > 10 * 60 * 1000) continue;
      if (now - (db.lastAutoByThread[threadID] || 0) < 15 * 60 * 1000) continue;
      db.lastAutoByThread[threadID] = now;
      writeDB(db);
      try {
        const syntheticEvent = { threadID, senderID: "system", body: "", attachments: [] };
        const result = await answer(api, syntheticEvent, "نازونا", true);
        if (result) await sendReply(api, threadID, result);
      } catch (error) {
        console.error("[NAZUNA AI] Autonomous message failed:", error.message);
      }
    }
  }, 180000);
  if (global.__nazunaAutonomousTimer.unref) global.__nazunaAutonomousTimer.unref();
}
function status(threadID) {
  const db = readDB();
  return {
    enabled: !!db.enabledThreads[String(threadID)],
    imageCount: db.imageLibrary.length,
    model: MODEL,
    apiKeyConfigured: !!String(process.env.GEMINI_API_KEY || "").trim()
  };
}

async function processIncoming(api, event) {
  if (!event?.isGroup || !event.threadID) return;
  const threadID = String(event.threadID);
  const db = readDB();
  if (!db.enabledThreads[threadID]) return;
  const senderID = String(event.senderID || event.userID || event.author || "");
  if (!senderID || senderID === getBotID(api)) return;
  const userName = getUserName(event);
  const incomingText = String(event.body || "").trim();
  if (isDeveloper(senderID)) {
    const nicknameMatch = incomingText.match(/(?:من\s+الآن\s+)?(?:ناديني|خلّيك\s+تناديني|خليكي\s+تناديني)\s+(.{1,30})$/i);
    if (nicknameMatch) {
      const nickname = nicknameMatch[1].trim().replace(/[.!؟،]+$/g, "").slice(0, 30);
      if (nickname) {
        db.core.developerNickname = nickname;
        writeDB(db);
      }
    }
  }
  addMessage(db, threadID, event, userName);
  const group = groupState(db, threadID);
  if (!group.groupName) {
    try {
      const info = await api.getThreadInfo(threadID);
      if (info?.threadName) {
        group.groupName = info.threadName;
        writeDB(db);
      }
    } catch {}
  }
  if (!isAddressed(event, getBotID(api)) || activeReplies.has(threadID)) return;
  activeReplies.add(threadID);
  try {
    const result = await answer(api, event, userName, false);
    if (result) await sendReply(api, threadID, result);
    else await new Promise(resolve => api.sendMessage(FAILURE_TEXT, threadID, () => resolve()));
  } catch (error) {
    console.error("[NAZUNA AI] Reply failed:", error.response?.status || error.message);
    await new Promise(resolve => api.sendMessage(FAILURE_TEXT, threadID, () => resolve()));
  } finally {
    activeReplies.delete(threadID);
  }
}

module.exports = {
  FAILURE_TEXT, isDeveloper, getBotID, addMessage, isAddressed, answer, sendReply,
  getUserName, saveImage, deleteImage, getImageLibrary, enabled, setEnabled,
  updateGroupName, startAutonomous, status, processIncoming, MODEL
};
