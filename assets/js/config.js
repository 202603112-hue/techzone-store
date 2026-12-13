/* ============================================================
   config.js  —  إعدادات الاتصال بالباك إند (Supabase)
   ------------------------------------------------------------
   ده الملف الوحيد اللي فيه بيانات الاتصال. متكرّرهاش في أي
   ملف تاني. المفتاح ده "publishable" ومصمّم يبقى في المتصفح،
   وحمايته بتيجي من Row Level Security جوه قاعدة البيانات.
   ⚠️ عمرك ما تحط هنا service_role key — ده بيدي صلاحية كاملة
   على الداتابيز وممنوع تمامًا في الواجهة.
   ============================================================ */

window.STORE_CONFIG = {
  supabaseUrl: "https://rmimvhvgrkyztnurgxqk.supabase.co",
  supabaseKey: "sb_publishable_fu7uAncvXUUB5t6I6FAgvw_VjdGo4iP",

  // اسم الـ bucket اللي صور المنتجات بتترفع فيه
  bucket: "product-images",

  // عنوان الرجوع بعد لينك الدخول (لازم يكون مضاف في Supabase → Auth → URL Configuration)
  dashboardUrl: "https://202603112-hue.github.io/techzone-store/dashboard.html",
};
