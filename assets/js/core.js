/* ============================================================
   core.js  —  الأدوات المشتركة بين المتجر ولوحة التحكم
   (التخزين، الحسابات، التنسيق، الأيقونات)
   ============================================================ */

/* ---------------- التخزين ----------------
   البيانات بتتحفظ في المتصفح نفسه (localStorage)، يعني الطلبات
   بتفضل موجودة لما تقفل الصفحة وتفتحها تاني.                      */
const KEYS = {
  settings: "tz.settings.v1",
  products: "tz.products.v1",
  orders:   "tz.orders.v1",
  cart:     "tz.cart.v1",
};

const LS = (function () {
  let memory = {};
  let ok = true;
  try {
    localStorage.setItem("__tz_test", "1");
    localStorage.removeItem("__tz_test");
  } catch (e) {
    ok = false;
  }
  return {
    available: ok,
    get(key, fallback) {
      if (!ok) return key in memory ? memory[key] : fallback;
      try {
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      if (!ok) { memory[key] = value; return; }
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        ok = false;
        memory[key] = value;
      }
    },
    del(key) {
      delete memory[key];
      if (ok) { try { localStorage.removeItem(key); } catch (e) {} }
    },
  };
})();

/* ---------------- الاتصال بالباك إند ---------------- */
/* البيانات الحقيقية بتيجي من Supabase، ولو الشبكة وقعت أو المشروع
   مش متاح بنرجع للبيانات المحلية في data.js عشان الصفحة تفضل شغالة. */
const LIVE = { products: null, categories: null, settings: null, online: false };
let __sb = null;

function supabaseClient() {
  if (__sb) return __sb;
  const cfg = window.STORE_CONFIG;
  if (!cfg || !cfg.supabaseUrl || !window.supabase) return null;
  __sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "tz-auth",
    },
  });
  return __sb;
}

/* ---------------- تحويل صفوف الداتابيز لشكل الواجهة ---------------- */
function mapProductRow(r) {
  const colors = Array.isArray(r.colors) && r.colors.length >= 2 ? r.colors : ["#7c3aed", "#0e7490"];
  return {
    id: r.id,
    name: r.name,
    category: r.category_id,
    price: Number(r.price) || 0,
    oldPrice: Number(r.old_price) || 0,
    stock: Number(r.stock) || 0,
    rating: Number(r.rating) || 0,
    sold: Number(r.sold) || 0,
    icon: r.icon || "box",
    colors: colors,
    desc: r.description || "",
    features: Array.isArray(r.features) ? r.features : [],
    image: r.image_url || "",
    active: r.is_active !== false,
    sortOrder: Number(r.sort_order) || 0,
  };
}

function mapSettingsRow(r) {
  if (!r) return null;
  return {
    storeName: r.store_name || "",
    tagline: r.tagline || "",
    currency: r.currency || "ج.م",
    shipping: Number(r.shipping_fee) || 0,
    freeShippingOver: Number(r.free_shipping_threshold) || 0,
    phone: r.phone || "",
    email: r.email || "",
    address: r.address || "",
    hours: r.hours || "",
    governorateShipping: r.governorate_shipping || {},
  };
}

function mapOrderRow(r, items, events) {
  return {
    id: r.id,
    number: r.order_number,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
    customer: {
      name: r.customer_name || "",
      phone: r.customer_phone || "",
      gov: r.governorate || "",
      address: r.address || "",
      notes: r.notes || "",
    },
    items: (items || []).map(function (i) {
      const unit = i.unit_price != null ? i.unit_price : i.price;
      return {
        productId: i.product_id,
        name: i.name,
        price: Number(unit) || 0,
        qty: Number(i.qty) || 0,
        lineTotal: Number(i.line_total) || 0,
        image: i.image_url || "",
      };
    }),
    subtotal: Number(r.subtotal) || 0,
    shipping: Number(r.shipping) || 0,
    discount: Number(r.discount) || 0,
    total: Number(r.total) || 0,
    payment: r.payment_method || "cod",
    status: r.status || "new",
    history: (events || []).map(function (e) {
      return { status: e.status, at: new Date(e.created_at).getTime(), note: e.note || "" };
    }),
  };
}

/* ---------------- الثوابت ---------------- */
const STATUSES = {
  new:       { label: "جديد",        color: "#2563eb", bg: "#e8efff" },
  confirmed: { label: "تم التأكيد",  color: "#7c3aed", bg: "#f1ebff" },
  shipped:   { label: "تم الشحن",    color: "#b45309", bg: "#fff3dd" },
  delivered: { label: "تم التسليم",  color: "#15803d", bg: "#e5f7ec" },
  cancelled: { label: "ملغي",        color: "#b91c1c", bg: "#fdeaea" },
};
const STATUS_ORDER = ["new", "confirmed", "shipped", "delivered", "cancelled"];

const PAYMENTS = {
  cod:    "الدفع عند الاستلام",
  card:   "بطاقة بنكية",
  wallet: "محفظة إلكترونية",
};

const GOVERNORATES = [
  "الإسكندرية", "القاهرة", "الجيزة", "القليوبية", "الدقهلية", "الشرقية",
  "الغربية", "المنوفية", "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد",
  "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء", "البحر الأحمر",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر",
  "أسوان", "الوادي الجديد", "مطروح",
];

/* ---------------- قاعدة البيانات ---------------- */
const DB = {
  settings() {
    const base = Object.assign({}, STORE_DATA.settings, LS.get(KEYS.settings, {}));
    return LIVE.settings ? Object.assign(base, LIVE.settings) : base;
  },
  saveSettings(patch) {
    LS.set(KEYS.settings, Object.assign(this.settings(), patch));
  },
  products() {
    if (LIVE.products && LIVE.products.length) return LIVE.products;
    const stored = LS.get(KEYS.products, null);
    if (Array.isArray(stored) && stored.length) return stored;
    const seeded = STORE_DATA.products.map((p) => Object.assign({}, p));
    LS.set(KEYS.products, seeded);
    return seeded;
  },
  saveProducts(list) {
    if (!LS.available) { LS.set(KEYS.products, list); return { ok: true }; }
    try {
      localStorage.setItem(KEYS.products, JSON.stringify(list));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e && e.name) || "Error" };
    }
  },
  orders() {
    let list = LS.get(KEYS.orders, null);
    if (list === null) {
      list = buildSeedOrders();
      LS.set(KEYS.orders, list);
    }
    return list;
  },
  saveOrders(list) {
    LS.set(KEYS.orders, list);
  },
  cart() {
    const c = LS.get(KEYS.cart, []);
    return Array.isArray(c) ? c : [];
  },
  saveCart(cart) {
    LS.set(KEYS.cart, cart);
  },
  resetAll() {
    Object.keys(KEYS).forEach((k) => LS.del(KEYS[k]));
    this.products();
    this.orders();
  },
};

/* ---------------- الأقسام ---------------- */
function categoriesList() {
  if (LIVE.categories && LIVE.categories.length) {
    return [{ id: "all", name: "كل المنتجات" }].concat(LIVE.categories);
  }
  return STORE_DATA.categories;
}

/* ---------------- الطلبات التجريبية ---------------- */
function buildSeedOrders() {
  const products = DB.products();
  const settings = DB.settings();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let counter = 1001;

  return STORE_DATA.sampleOrders.map((seed, index) => {
    const created = today.getTime() - seed.agoDays * 86400000 + seed.hour * 3600000;
    const items = seed.items.map(([pid, qty]) => {
      const p = products.find((x) => x.id === pid);
      return {
        productId: pid,
        name: p ? p.name : pid,
        price: p ? p.price : 0,
        qty: qty,
      };
    });
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const shipping =
      settings.freeShippingOver > 0 && subtotal >= settings.freeShippingOver
        ? 0
        : settings.shipping;
    return {
      id: "ord_seed_" + index,
      number: "TZ-" + counter++,
      createdAt: created,
      customer: seed.customer,
      items: items,
      subtotal: subtotal,
      shipping: shipping,
      total: subtotal + shipping,
      payment: seed.payment,
      status: seed.status,
      history: [{ status: seed.status, at: created }],
    };
  }).sort((a, b) => b.createdAt - a.createdAt);
}

/* ---------------- السلة ---------------- */
function cartLines(cart) {
  const products = DB.products();
  const lines = [];
  (cart || DB.cart()).forEach((item) => {
    const p = products.find((x) => x.id === item.productId);
    if (!p) return;
    lines.push({
      product: p,
      qty: item.qty,
      lineTotal: p.price * item.qty,
    });
  });
  return lines;
}

function cartTotals(cart) {
  const settings = DB.settings();
  const lines = cartLines(cart);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const shipping =
    lines.length === 0 || (settings.freeShippingOver > 0 && subtotal >= settings.freeShippingOver)
      ? 0
      : settings.shipping;
  return {
    lines: lines,
    count: lines.reduce((s, l) => s + l.qty, 0),
    subtotal: subtotal,
    shipping: shipping,
    total: subtotal + shipping,
  };
}

/* ---------------- صور المنتجات ---------------- */
function gradientOf(p) {
  const c = (p && p.colors) || ["#7c3aed", "#0e7490"];
  return "linear-gradient(135deg," + c[0] + "," + c[1] + ")";
}

/* بترجّع صورة المنتج لو موجودة، وإلا الأيقونة + التدرّج اللوني */
function mediaInner(p, iconSize) {
  if (p && p.image) {
    return (
      '<img class="media-img" src="' + escapeHtml(p.image) + '" alt="' +
      escapeHtml(p.name || "") + '" loading="lazy" ' +
      "onerror=\"this.style.display='none'\">"
    );
  }
  return icon((p && p.icon) || "box", iconSize);
}

/* تصغير صورة من الجهاز وتحويلها JPEG قبل الحفظ */
function downscaleImage(file, maxEdge, quality) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onerror = function () { reject(new Error("read")); };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () { reject(new Error("decode")); };
      img.onload = function () {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const edge = maxEdge || 900;
        const scale = Math.min(1, edge / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality || 0.82);
        resolve({ dataUrl: dataUrl, width: w, height: h, bytes: Math.round(dataUrl.length * 0.75) });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------------- التنسيق ---------------- */
const AR_MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const AR_DAYS = ["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];

function money(n) {
  const value = Math.round(Number(n) || 0);
  return value.toLocaleString("en-US") + " " + DB.settings().currency;
}
function moneyPlain(n) {
  return (Math.round(Number(n) || 0)).toLocaleString("en-US");
}
function fmtDate(ts) {
  const d = new Date(ts);
  return d.getDate() + " " + AR_MONTHS[d.getMonth()] + " " + d.getFullYear();
}
function fmtTime(ts) {
  const d = new Date(ts);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const suffix = h < 12 ? "ص" : "م";
  h = h % 12 || 12;
  return h + ":" + m + " " + suffix;
}
function fmtDateTime(ts) {
  return fmtDate(ts) + " — " + fmtTime(ts);
}
function timeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "الآن";
  if (mins < 60) return "من " + mins + " دقيقة";
  const hours = Math.floor(mins / 60);
  if (hours < 24) return "من " + hours + " ساعة";
  const days = Math.floor(hours / 24);
  if (days === 1) return "امبارح";
  if (days < 30) return "من " + days + " يوم";
  return fmtDate(ts);
}
function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------------- الأيقونات ---------------- */
const ICON_PATHS = {
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.4" y="13.6" width="5.2" height="7.4" rx="2.6"/><rect x="16.4" y="13.6" width="5.2" height="7.4" rx="2.6"/>',
  earbuds: '<path d="M8.5 3.5a3 3 0 0 1 3 3v6a3 3 0 1 1-6 0v-6a3 3 0 0 1 3-3z"/><path d="M8.5 15.5v4"/><path d="M16.5 4a3 3 0 0 0-3 3v5a3 3 0 1 0 6 0V7a3 3 0 0 0-3-3z" opacity=".55"/><path d="M16.5 15v4.5" opacity=".55"/>',
  watch: '<rect x="6.6" y="6" width="10.8" height="12" rx="3.4"/><path d="M9.2 6V2.8h5.6V6"/><path d="M9.2 18v3.2h5.6V18"/><path d="M12 9.6v2.6l1.8 1.1"/>',
  keyboard: '<rect x="2" y="6.6" width="20" height="10.8" rx="2.6"/><path d="M6 10.4h.01M9.4 10.4h.01M12.8 10.4h.01M16.2 10.4h.01M8 14h8"/>',
  mouse: '<rect x="7" y="2.6" width="10" height="18.8" rx="5"/><path d="M12 7v4.4"/>',
  speaker: '<rect x="6" y="2.6" width="12" height="18.8" rx="2.6"/><circle cx="12" cy="8.4" r="2.4"/><circle cx="12" cy="15.8" r="3.4"/>',
  powerbank: '<rect x="6" y="2.6" width="12" height="18.8" rx="3"/><path d="M13.4 7l-3.2 6h3l-1.2 4 4-6.4h-3z"/>',
  charger: '<rect x="5.4" y="7" width="13.2" height="13.4" rx="3.4"/><path d="M9.2 3.4v3.6M14.8 3.4v3.6"/><path d="M9.6 13.6h4.8"/>',
  hub: '<rect x="2.4" y="7.4" width="19.2" height="8.4" rx="2.6"/><path d="M7 15.8V19M12 15.8V19M17 15.8V19"/><path d="M6.6 11.6h1.6M10.6 11.6h1.6M14.6 11.6h1.6"/>',
  stand: '<path d="M4.6 14.6l3.6-9.2h7.6l3.6 9.2"/><path d="M2.6 18.4h18.8"/><path d="M9 18.4h6"/>',
  ssd: '<rect x="5" y="2.6" width="14" height="18.8" rx="3"/><path d="M9 7.6h6M9 11.6h6M9 15.6h3.4"/>',
  webcam: '<circle cx="12" cy="9.4" r="5.4"/><circle cx="12" cy="9.4" r="1.8"/><path d="M7.4 20.4h9.2"/><path d="M12 14.8v5.6"/>',
  controller: '<path d="M7.4 7.6h9.2a4.4 4.4 0 0 1 4.4 4.4v2.6a2.9 2.9 0 0 1-4.9 2.1l-1.8-1.7h-4.6L7.9 16.7A2.9 2.9 0 0 1 3 14.6V12a4.4 4.4 0 0 1 4.4-4.4z"/><path d="M7.6 11.4h2.2M8.7 10.3v2.2"/><circle cx="15.8" cy="11.6" r=".9"/>',
  ringlight: '<circle cx="12" cy="9" r="6.4"/><circle cx="12" cy="9" r="2.6"/><path d="M12 15.4v3.2"/><path d="M8 21.4l4-2.8 4 2.8"/>',
  bulb: '<path d="M9.4 17.6a6 6 0 1 1 5.2 0v1.8H9.4z"/><path d="M9.8 21.4h4.4"/><path d="M12 8v3.6"/>',
  box: '<path d="M3.4 8.2L12 3.6l8.6 4.6v7.6L12 20.4 3.4 15.8z"/><path d="M3.4 8.2L12 12.8l8.6-4.6M12 12.8v7.6"/>',
  truck: '<rect x="1.8" y="6.4" width="12" height="9.6" rx="1.6"/><path d="M13.8 9.6h3.8l3.6 3.6v3.2h-7.4z"/><circle cx="6" cy="18.4" r="1.9"/><circle cx="17" cy="18.4" r="1.9"/>',
  shield: '<path d="M12 2.8l7.4 3v6.1c0 4.3-3 7.6-7.4 9.3-4.4-1.7-7.4-5-7.4-9.3V5.8z"/><path d="M8.8 12l2.4 2.4 4-4.4"/>',
  card: '<rect x="2.4" y="5.4" width="19.2" height="13.2" rx="2.6"/><path d="M2.4 10h19.2"/><path d="M6.4 14.6h3.2"/>',
  phone: '<path d="M7 3.6h3.2l1.6 4-2 1.4a10.4 10.4 0 0 0 5.2 5.2l1.4-2 4 1.6V17a3.4 3.4 0 0 1-3.6 3.4C10.2 20 4 13.8 3.6 7.2A3.4 3.4 0 0 1 7 3.6z"/>',
  search: '<circle cx="11" cy="11" r="6.6"/><path d="M16 16l4.4 4.4"/>',
  cart: '<circle cx="9.4" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.4 3.4h2.6l2.6 11.2h11.2l2.2-8H6.4"/>',
  star: '<path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.8l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
  check: '<path d="M4.6 12.4l4.8 4.8 10-10"/>',
  trash: '<path d="M4 7h16"/><path d="M9.4 7V4.4h5.2V7"/><path d="M6.4 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.6 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  arrow: '<path d="M14 5l-7 7 7 7"/>',
  box2: '<rect x="3.4" y="6.4" width="17.2" height="13.2" rx="2.6"/><path d="M3.4 10.4h17.2"/>',
  home: '<path d="M3.6 10.4L12 3.4l8.4 7v9.2a1.4 1.4 0 0 1-1.4 1.4H5a1.4 1.4 0 0 1-1.4-1.4z"/><path d="M9.4 20.4v-6h5.2v6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 12H2.1M21.9 12h-2.4M6.7 6.7L5 5M19 19l-1.7-1.7M17.3 6.7L19 5M5 19l1.7-1.7"/>',
  download: '<path d="M12 3.6v11.2"/><path d="M7.4 10.6L12 15.2l4.6-4.6"/><path d="M4 19.6h16"/>',
  edit: '<path d="M16.4 3.6l4 4L9.2 18.8l-5 1 1-5z"/><path d="M14.4 5.6l4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.2 2"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v6M12 7.6h.01"/>',
  pin: '<path d="M12 21.4s6.6-5.4 6.6-11A6.6 6.6 0 0 0 5.4 10.4c0 5.6 6.6 11 6.6 11z"/><circle cx="12" cy="10.2" r="2.4"/>',
  mail: '<rect x="2.6" y="5" width="18.8" height="14" rx="2.6"/><path d="M3.4 6.6L12 13l8.6-6.4"/>',
};

function icon(name, size, extraClass) {
  const path = ICON_PATHS[name] || ICON_PATHS.box;
  return (
    '<svg class="ico ' + (extraClass || "") + '" viewBox="0 0 24 24" width="' + (size || 20) +
    '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + "</svg>"
  );
}

function stars(rating) {
  const full = Math.round(Number(rating) || 0);
  let out = '<span class="stars" aria-label="' + rating + ' من 5">';
  for (let i = 1; i <= 5; i++) {
    out +=
      '<svg viewBox="0 0 24 24" width="13" height="13" fill="' +
      (i <= full ? "currentColor" : "none") +
      '" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' + ICON_PATHS.star + "</svg>";
  }
  out += "</span>";
  return out;
}

/* ---------------- التنبيهات ---------------- */
function toast(message, type) {
  let host = document.getElementById("toasts");
  if (!host) {
    host = document.createElement("div");
    host.id = "toasts";
    host.className = "toasts";
    document.body.appendChild(host);
  }
  const node = document.createElement("div");
  node.className = "toast toast--" + (type || "ok");
  node.innerHTML =
    icon(type === "bad" ? "info" : "check", 18) + "<span>" + escapeHtml(message) + "</span>";
  host.appendChild(node);
  requestAnimationFrame(() => node.classList.add("is-in"));
  setTimeout(() => {
    node.classList.remove("is-in");
    setTimeout(() => node.remove(), 250);
  }, 2800);
}

/* ---------------- أدوات DOM ---------------- */
function qs(sel, root) { return (root || document).querySelector(sel); }
function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

/* ---------------- إنشاء طلب جديد ---------------- */
function nextOrderNumber() {
  const orders = DB.orders();
  const numbers = orders
    .map((o) => parseInt(String(o.number).replace(/\D/g, ""), 10))
    .filter((n) => !isNaN(n));
  const max = numbers.length ? Math.max.apply(null, numbers) : 1000;
  return "TZ-" + (max + 1);
}

function createOrder(payload) {
  const settings = DB.settings();
  const items = payload.items.map((i) => ({
    productId: i.productId,
    name: i.name,
    price: i.price,
    qty: i.qty,
  }));
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping =
    settings.freeShippingOver > 0 && subtotal >= settings.freeShippingOver ? 0 : settings.shipping;
  const now = Date.now();
  const order = {
    id: "ord_" + now + "_" + Math.floor(Math.random() * 1000),
    number: nextOrderNumber(),
    createdAt: now,
    customer: payload.customer,
    items: items,
    subtotal: subtotal,
    shipping: shipping,
    total: subtotal + shipping,
    payment: payload.payment,
    status: "new",
    history: [{ status: "new", at: now }],
  };
  const orders = DB.orders();
  orders.unshift(order);
  DB.saveOrders(orders);

  // خصم الكمية من المخزون
  const products = DB.products();
  items.forEach((item) => {
    const p = products.find((x) => x.id === item.productId);
    if (p) p.stock = Math.max(0, Number(p.stock || 0) - item.qty);
  });
  DB.saveProducts(products);
  return order;
}
