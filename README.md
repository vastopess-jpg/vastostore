# VASTO Store
- `store/` الموقع الرئيسي (فيه مجلد public/img للصور)
- `admin/` لوحة التحكم
مربوطين بنفس قاعدة KV (الاسم DB).

## التركيب
1. ارفع محتوى المجلد لمستودع GitHub (امسح القديم قبل).
2. Cloudflare > Storage & Databases > KV: استعمل نفس الـ namespace القديم (أو أنشئ واحد) وانسخ الـ ID.
3. حط الـ ID في `store/wrangler.jsonc` و `admin/wrangler.jsonc` بدل `PUT_KV_ID_HERE` (نفس الـ ID في الاثنين، هذا هو الربط).
4. Workers & Pages: مشروع `vasto-store` (Root directory = `store`) ومشروع `vasto-store-admin` (Root directory = `admin`)، Deploy command: `npx wrangler deploy`.
5. في `vasto-store-admin` > Settings > Variables and Secrets: Secret اسمه `ADMIN_PASSWORD`.

ما تكتبش كلمة السر في أي ملف في GitHub.

## ملاحظة
قائمة النصوص القابلة للتعديل (t1, t2...) منسوخة داخل admin/public/index.html. إذا بدلت نص ثابت في store/public/index.html خبرني نجدد القائمة.
