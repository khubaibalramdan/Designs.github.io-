// تنزيل التطبيقات الخاصة بكود سري (مثل Changan EADO EV).
// الكود لا يُكتب هنا: نحفظ بصمته فقط (SHA-256)، فلا أحد يقدر يعرف الكود من هذا الملف.
// الملف نفسه في R2 تحت مسار مخفي، ولا يظهر في latest.json العام.
// بعد 8 محاولات خاطئة من نفس الجهاز باليوم يُوقَف التنزيل حتى اليوم التالي.
const APPS = {
  changan: {
    prefix: "private/changan/",
    name: "changan-eado-ev.apk",
    // بصمات الأكواد. لإيقاف كود: احذف سطره. الرقم = رقم الكود في ملف الأكواد.
    codes: [
  "c63692c570eef2306be3f39ba858d9f944b20f1a332bfc3f5b2330446bb3597b", // 1
  "e9681e94cf8cb6d2ad691c6e59baa8296b1e59232356786b8a029d5fe3937d70", // 2
  "3e7a699ee3f73c0d533052f2629145cc5370d71ab13a129b20965b0866b69616", // 3
  "a61d3735a375ec7d597a4298cb618def774d73068dac5b14264e56a438f60aaf", // 4
  "df1e372b1280a31001ebc57d037e662c845349b8c7212ca623fadcc2255aa2d3", // 5
  "5f87555ccb8e83904249c5db5e4c224629f647be4b08068896bdb7fd603258dd", // 6
  "f45bdc7f91e0007787e3eeabcef933103e4fd16b7fbfdd550a1b99d08f30b69f", // 7
  "0ee2c7f76207fdc13277f26c3e3104a81e534c3e05454d20dfaf7351ed21fab7", // 8
  "75123b3002fce2d84bfe24fabb2a41e8a429e06b8f427614704f1687680fae73", // 9
  "bc0163a4e4bb9b5189acbe0d0cff6fa48d9e8b0dbc2edd0f6d06dabef51ca226", // 10
    ]
  }
};
const MAX_WRONG = 8;

const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, "0")).join("");

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 });
  let b;
  try { b = await request.json(); } catch (_) { return new Response(null, { status: 400 }); }
  const app = APPS[b && b.app];
  if (!app || typeof b.code !== "string") return new Response(null, { status: 400 });

  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  const who = await sha(ip + "|" + day);           // لا نحفظ عنوان الجهاز نفسه
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS wrong (who TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)").run();
  const row = await env.DB.prepare("SELECT n FROM wrong WHERE who = ?1").bind(who).first();
  if (row && row.n >= MAX_WRONG) return new Response("locked", { status: 429 });

  const clean = b.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!app.codes.includes(await sha(clean))) {
    await env.DB.prepare("INSERT INTO wrong (who, day, n) VALUES (?1, ?2, 1) ON CONFLICT (who) DO UPDATE SET n = n + 1")
      .bind(who, day).run();
    return new Response("wrong", { status: 401 });
  }

  // أحدث نسخة في المسار المخفي
  const list = await env.APPS.list({ prefix: app.prefix });
  const obj = list.objects.filter(o => o.key.endsWith(".apk")).sort((a, z) => z.uploaded - a.uploaded)[0];
  if (!obj) return new Response("missing", { status: 404 });
  const file = await env.APPS.get(obj.key);
  if (!file) return new Response("missing", { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(file.size),
      "Content-Disposition": `attachment; filename="${app.name}"`,
      "Cache-Control": "no-store"
    }
  });
}
