/* ============================================================
   data.js  —  بيانات المتجر (عدّل من هنا)
   ------------------------------------------------------------
   كل حاجة في الملف ده هي "داتا": اسم المتجر، الأقسام، المنتجات،
   والطلبات التجريبية اللي بتظهر أول مرة في لوحة التحكم.
   لو عايز تضيف منتج جديد أو تغيّر سعر، ده المكان الصح.
   ============================================================ */

const STORE_DATA = {
  // ---------- إعدادات المتجر ----------
  settings: {
    storeName: "تِك زون",
    tagline: "إلكترونيات أصلية بضمان سنة",
    currency: "ج.م",
    shipping: 60,            // مصاريف الشحن
    freeShippingOver: 1500,  // شحن مجاني فوق المبلغ ده
    phone: "0100 000 0000",
    email: "hello@techzone.example",
    address: "العنوان التجريبي — الإسكندرية",
    hours: "كل يوم من ١٠ ص إلى ١٠ م",
    adminCode: "1234",       // كود دخول لوحة التحكم — غيّره قبل النشر
  },

  // ---------- الأقسام ----------
  categories: [
    { id: "all",    name: "كل المنتجات" },
    { id: "audio",  name: "سماعات" },
    { id: "wear",   name: "ساعات ذكية" },
    { id: "gaming", name: "جيمنج" },
    { id: "power",  name: "شواحن وباور بانك" },
    { id: "pc",     name: "كمبيوتر وملحقات" },
    { id: "home",   name: "المنزل الذكي" },
  ],

  // ---------- المنتجات ----------
  // icon: اسم الأيقونة (headphones, watch, keyboard, mouse, speaker,
  //       powerbank, charger, hub, stand, ssd, webcam, controller,
  //       ringlight, bulb, box)
  // colors: [لون البداية, لون النهاية] لخلفية صورة المنتج
  products: [
    {
      id: "p1", name: "سماعة JBL Tune 520BT بلوتوث",
      category: "audio", price: 1299, oldPrice: 1650, stock: 24,
      rating: 4.6, sold: 312, icon: "headphones",
      colors: ["#7c3aed", "#4f46e5"],
      desc: "سماعة لاسلكية فوق الأذن بصوت JBL Pure Bass وبطارية تدوم ٥٧ ساعة، خفيفة ومريحة للاستخدام اليومي.",
      features: ["بطارية ٥٧ ساعة", "بلوتوث 5.3", "ميكروفون مدمج للمكالمات"]
    },
    {
      id: "p2", name: "سماعة Sony WH-CH720N عازلة للضوضاء",
      category: "audio", price: 4850, oldPrice: 5600, stock: 8,
      rating: 4.8, sold: 96, icon: "headphones",
      colors: ["#0f172a", "#334155"],
      desc: "عزل ضوضاء نشط من سوني بوزن ١٩٢ جرام فقط، مع بطارية ٣٥ ساعة ووضع Ambient للسمع المحيط.",
      features: ["عزل ضوضاء نشط", "بطارية ٣٥ ساعة", "وزن خفيف ١٩٢ جم"]
    },
    {
      id: "p3", name: "سماعة أذن Anker Soundcore Life P2",
      category: "audio", price: 950, oldPrice: 1200, stock: 40,
      rating: 4.4, sold: 540, icon: "earbuds",
      colors: ["#0891b2", "#0e7490"],
      desc: "إيربودز بعلبة شحن تعطي ٤٠ ساعة استخدام، ومقاومة للماء IPX7 مناسبة للرياضة.",
      features: ["٤٠ ساعة مع العلبة", "مقاومة للماء IPX7", "٤ ميكروفونات للمكالمات"]
    },
    {
      id: "p4", name: "ساعة Apple Watch SE 2 - 44mm",
      category: "wear", price: 12900, oldPrice: 14500, stock: 5,
      rating: 4.9, sold: 74, icon: "watch",
      colors: ["#1e293b", "#475569"],
      desc: "ساعة آبل الجديدة بشاشة Retina، تتبع التمرين والنوم ومكالمات بلوتوث، متوافقة مع آيفون فقط.",
      features: ["شاشة Retina 44mm", "تتبع التمرين والنوم", "مقاومة للماء 50m"]
    },
    {
      id: "p5", name: "ساعة Xiaomi Smart Band 8",
      category: "wear", price: 1450, oldPrice: 1700, stock: 33,
      rating: 4.5, sold: 620, icon: "watch",
      colors: ["#0d9488", "#0f766e"],
      desc: "ساعة رياضية خفيفة بشاشة AMOLED وبطارية ١٦ يوم، مع أكثر من ١٥٠ وضع تمرين.",
      features: ["بطارية ١٦ يوم", "شاشة AMOLED", "+١٥٠ وضع تمرين"]
    },
    {
      id: "p6", name: "كيبورد ميكانيكي Redragon K552",
      category: "gaming", price: 1850, oldPrice: 2200, stock: 12,
      rating: 4.7, sold: 210, icon: "keyboard",
      colors: ["#be123c", "#7f1d1d"],
      desc: "كيبورد ميكانيكي بإضاءة RGB وسويتشات حمراء سريعة، هيكل معدني مقاوم للاستخدام الطويل.",
      features: ["سويتشات حمراء", "إضاءة RGB", "هيكل معدني"]
    },
    {
      id: "p7", name: "ماوس لوجيتك G102 Lightsync",
      category: "gaming", price: 890, oldPrice: 1050, stock: 27,
      rating: 4.6, sold: 430, icon: "mouse",
      colors: ["#4338ca", "#3730a3"],
      desc: "ماوس جيمنج بحساس ٨٠٠٠ DPI وإضاءة RGB، خفيف ودقيق في الألعاب التنافسية.",
      features: ["حساس 8000 DPI", "٦ أزرار قابلة للبرمجة", "إضاءة RGB"]
    },
    {
      id: "p8", name: "سماعة جيمنج HyperX Cloud II",
      category: "gaming", price: 3400, oldPrice: 3900, stock: 6,
      rating: 4.8, sold: 128, icon: "headphones",
      colors: ["#b91c1c", "#111827"],
      desc: "سماعة جيمنج بصوت 7.1 محيطي ووسادات جلدية مريحة، ميكروفون قابل للفصل.",
      features: ["صوت 7.1 محيطي", "ميكروفون قابل للفصل", "وسادات ميموري فوم"]
    },
    {
      id: "p9", name: "باور بانك Anker 20000mAh 22.5W",
      category: "power", price: 1650, oldPrice: 1950, stock: 18,
      rating: 4.7, sold: 380, icon: "powerbank",
      colors: ["#0f766e", "#115e59"],
      desc: "بطارية متنقلة ٢٠٠٠٠ مللي أمبير بشحن سريع ٢٢.٥ وات، تشحن الموبايل حوالي ٤ مرات.",
      features: ["٢٠٠٠٠ مللي أمبير", "شحن سريع 22.5W", "منفذين USB + Type-C"]
    },
    {
      id: "p10", name: "شاحن سريع GaN 65W ثلاث منافذ",
      category: "power", price: 1100, oldPrice: 1350, stock: 22,
      rating: 4.5, sold: 265, icon: "charger",
      colors: ["#1d4ed8", "#1e40af"],
      desc: "شاحن صغير بتقنية GaN يشحن اللابتوب والموبايل في نفس الوقت، مناسب للسفر.",
      features: ["قدرة 65W", "٣ منافذ", "حجم صغير للسفر"]
    },
    {
      id: "p11", name: "USB-C Hub 7 في 1",
      category: "pc", price: 1250, oldPrice: 1500, stock: 15,
      rating: 4.4, sold: 190, icon: "hub",
      colors: ["#475569", "#1e293b"],
      desc: "هَب بمنافذ HDMI 4K وUSB 3.0 وقارئ كروت SD، يحوّل اللابتوب لمحطة عمل كاملة.",
      features: ["HDMI 4K", "٣ منافذ USB 3.0", "قارئ كروت SD/TF"]
    },
    {
      id: "p12", name: "ستاند لابتوب ألومنيوم قابل للتعديل",
      category: "pc", price: 750, oldPrice: 950, stock: 30,
      rating: 4.3, sold: 145, icon: "stand",
      colors: ["#94a3b8", "#64748b"],
      desc: "ستاند ألومنيوم بارتفاع قابل للتعديل، بيخفف ضغط الرقبة ويساعد في تهوية اللابتوب.",
      features: ["ألومنيوم متين", "ارتفاع قابل للتعديل", "قابل للطي"]
    },
    {
      id: "p13", name: "SSD خارجي Samsung T7 1TB",
      category: "pc", price: 4200, oldPrice: 4900, stock: 7,
      rating: 4.8, sold: 88, icon: "ssd",
      colors: ["#0e7490", "#155e75"],
      desc: "هارد خارجي بسرعة نقل تصل لـ١٠٥٠ ميجا/ثانية، محمي من الصدمات وبصمة صغيرة الحجم.",
      features: ["سرعة 1050 MB/s", "سعة 1TB", "حماية بكلمة سر"]
    },
    {
      id: "p14", name: "ويب كام Logitech C920 HD Pro",
      category: "pc", price: 2900, oldPrice: 3300, stock: 4,
      rating: 4.6, sold: 64, icon: "webcam",
      colors: ["#334155", "#0f172a"],
      desc: "كاميرا 1080p بميكروفونين ستيريو، مثالية للاجتماعات والمحاضرات أونلاين.",
      features: ["تصوير 1080p", "ميكروفون ستيريو", "تركيب على الشاشة"]
    },
    {
      id: "p15", name: "رينج لايت 10 بوصة مع ستاند",
      category: "home", price: 650, oldPrice: 800, stock: 25,
      rating: 4.2, sold: 210, icon: "ringlight",
      colors: ["#c026d3", "#86198f"],
      desc: "إضاءة دائرية بثلاث درجات لون و١٠ مستويات سطوع، مع حامل موبايل وستاند تلسكوبي.",
      features: ["٣ درجات لون", "١٠ مستويات سطوع", "حامل موبايل"]
    },
    {
      id: "p16", name: "لمبة ذكية Tuya واي فاي RGB",
      category: "home", price: 320, oldPrice: 420, stock: 60,
      rating: 4.1, sold: 470, icon: "bulb",
      colors: ["#f59e0b", "#b45309"],
      desc: "لمبة بتتحكم فيها من الموبايل أو بالصوت، ١٦ مليون لون وجدولة تشغيل تلقائي.",
      features: ["١٦ مليون لون", "تحكم بالصوت", "جدولة تلقائية"]
    }
  ],

  // ---------- طلبات تجريبية (بتتحوّل لطلبات كاملة أول تشغيل) ----------
  // items: [رقم المنتج, الكمية]
  sampleOrders: [
    {
      agoDays: 0, hour: 11, status: "new", payment: "cod",
      customer: { name: "محمود سعيد", phone: "01012345678", gov: "الإسكندرية", address: "١٥ شارع جمال عبد الناصر، سموحة، الدور ٣", notes: "يتصل قبل التوصيل" },
      items: [["p1", 1], ["p16", 2]]
    },
    {
      agoDays: 0, hour: 9, status: "new", payment: "card",
      customer: { name: "سارة عبد العزيز", phone: "01123456789", gov: "القاهرة", address: "٧ شارع ٩، المعادي، الدور ٢", notes: "" },
      items: [["p4", 1]]
    },
    {
      agoDays: 1, hour: 18, status: "confirmed", payment: "cod",
      customer: { name: "أحمد فتحي", phone: "01234567890", gov: "الجيزة", address: "٢٢ شارع الهرم، فيصل", notes: "التوصيل بعد ٦ م" },
      items: [["p9", 1], ["p10", 1]]
    },
    {
      agoDays: 1, hour: 14, status: "shipped", payment: "card",
      customer: { name: "منة الله حسن", phone: "01098765432", gov: "الدقهلية", address: "شارع الجيش، المنصورة، عمارة ٤", notes: "" },
      items: [["p13", 1], ["p11", 1]]
    },
    {
      agoDays: 2, hour: 20, status: "delivered", payment: "cod",
      customer: { name: "كريم إبراهيم", phone: "01112223334", gov: "الإسكندرية", address: "٤ شارع المشير، العجمي", notes: "" },
      items: [["p6", 1], ["p7", 1]]
    },
    {
      agoDays: 3, hour: 12, status: "delivered", payment: "wallet",
      customer: { name: "نورهان مجدي", phone: "01277778888", gov: "الغربية", address: "شارع البحر، طنطا", notes: "الشقة في الدور الأول" },
      items: [["p5", 1], ["p15", 1]]
    },
    {
      agoDays: 4, hour: 16, status: "cancelled", payment: "cod",
      customer: { name: "يوسف الشريف", phone: "01066667777", gov: "الإسكندرية", address: "شارع أبو قير، سبورتنج", notes: "العميل طلب إلغاء بعد المكالمة" },
      items: [["p8", 1]]
    },
    {
      agoDays: 5, hour: 10, status: "delivered", payment: "card",
      customer: { name: "هبة سمير", phone: "01555554444", gov: "القاهرة", address: "٩ شارع الثورة، مصر الجديدة", notes: "" },
      items: [["p2", 1], ["p3", 1]]
    },
    {
      agoDays: 6, hour: 21, status: "delivered", payment: "cod",
      customer: { name: "عمر خالد", phone: "01011112222", gov: "الإسكندرية", address: "١٨ شارع النبي دانيال، العطارين", notes: "" },
      items: [["p12", 1], ["p14", 1]]
    }
  ]
};
