# VASTO Store
- `store/` الموقع الرئيسي
- `admin/` لوحة التحكم
مربوطين بنفس قاعدة KV.

## التركيب
1. ارفع محتوى المجلد لمستودع GitHub.
2. Cloudflare > Storage & Databases > KV > أنشئ namespace وانسخ الـ ID.
3. حط الـ ID في `store/wrangler.jsonc` و `admin/wrangler.jsonc` بدل `PUT_KV_ID_HERE`.
4. Workers & Pages > Create > Import repository:
   - المشروع `vasto-store` و Root directory = `store`
   - نفس المستودع مرة ثانية: `vasto-store-admin` و Root directory = `admin`
   - Deploy command: `npx wrangler deploy`
5. في `vasto-store-admin` > Settings > Variables and Secrets: أضف Secret اسمه `ADMIN_PASSWORD`.

ما تكتبش كلمة السر في أي ملف في GitHub.
