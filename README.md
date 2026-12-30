# NAZUNA CHAN

مشروع بوت مراسلة باسم **NAZUNA CHAN**.

## الأوامر الحالية
- `!help` — عرض قائمة الأوامر.
- `!box` — إدارة المجموعة ومعلوماتها.
- `!sing` — البحث عن الأغاني وإرسالها.
- `!ytb` — البحث عن فيديوهات يوتيوب وتحميل الصوت أو الفيديو.
- `!pintrest` — البحث عن الصور في Pinterest.

## التثبيت
```bash
npm install
```

## التشغيل
```bash
npm start
```

## ملاحظات
- بادئة الأوامر الافتراضية: `!`.
- لغة رسائل البوت: العربية.
- ملفات بيانات الحساب والجلسة غير مضمّنة في هذه النسخة.
- لا تشارك ملفات الإعدادات أو بيانات الدخول مع الآخرين.


## NAZUNA AI

The NAZUNA AI module is included in `func/nazunaAI` and uses the Gemini API.
It is disabled by default and is enabled separately in each group by the developer.

### Railway environment variables

Add these variables in Railway (never put a real API key in GitHub):

- `GEMINI_API_KEY`: your Gemini API key.
- `NAZUNA_DEVELOPER_UID`: the developer's Facebook user ID.
- `GEMINI_MODEL`: defaults to `gemini-3.8-flash`.
- `NAZUNA_DATA_DIR`: set to `/app/storage/nazuna-ai` when a Railway Volume is mounted at `/app/storage`.

Attach a Railway Volume at `/app/storage` to preserve the AI memory and saved image library across redeployments. Without persistent storage, these files may be lost when the service is redeployed.

### Developer-only commands

- `!Nazuna on` — enable NAZUNA AI in the current group.
- `!Nazuna off` — disable it in the current group.
- `!Nazuna status` — show the current group status.
- `!حفظ` — reply to an image and save it to the categorized image library.
- `!حذف صورة <number>` — remove a saved image by its stable number.

All of these commands check `NAZUNA_DEVELOPER_UID` (or `nazunaAI.developerUID` in config). Regular group members cannot operate them.

### Behavior

- The model is Gemini 3 Flash family (`gemini-3.8-flash` by default).
- Temporary API failures are retried after 2, 4, and 8 seconds.
- If a response still fails, the bot sends the configured Arabic fallback message.
- Hybrid memory keeps shared character settings and separate per-group conversation context/facts.
- The image library classifies saved images and selects a matching image after each AI response, avoiding the last image sent in that group when possible.
- Smart autonomous participation checks every 3 minutes and only speaks when recent group activity makes it appropriate; it also applies a per-group cooldown.
- Image understanding is attempted when a member addresses NAZUNA AI with an image attached.

The module stores group message context and member display names only while NAZUNA AI is enabled in that group. Inform group members before enabling it. Provide a way to request removal of saved images or stored information.

Note: retries help with temporary network or rate-limit failures, but they do not bypass Gemini quotas or guarantee free-tier availability. Check the API project quota if repeated 429 responses continue.
