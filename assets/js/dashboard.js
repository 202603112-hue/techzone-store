/* ============================================================
   dashboard.js  —  لوحة تحكم صاحب المتجر (متصلة بـ Supabase)
   ------------------------------------------------------------
   الدخول بلينك على الإيميل (magic link)، والبيانات كلها من قاعدة
   البيانات: الطلبات، المنتجات، الإعدادات، وصور المنتجات.
   ============================================================ */

const CFG = window.STORE_CONFIG || {};

const DASH = {
  view: "overview",
  status: "all",
  query: "",
  orders: [],
  products: [],
  categories: [],
  settings: {},
  user: null,
  isAdmin: false,
  live: false,
  unread: 0,
  channel: null,
  booted: false,
  wired: false,
  retryTimer: null,
  retryDelay: 4000,
};

const VIEW_TITLES = {
  overview: ["نظرة عامة", "ملخص أداء المتجر والطلبات الجديدة"],
  orders: ["الطلبات", "كل الطلبات الواردة — غيّر الحالة وافتح التفاصيل"],
  products: ["المنتجات", "الأسعار والمخزون — أي تعديل بيظهر في المتجر فورًا"],
  settings: ["إعدادات المتجر", "بيانات المتجر، الشحن، والنسخ الاحتياطي"],
};

let sb = null;

/* ---------------- أدوات ---------------- */
function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add("is-open");
  m.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}
function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove("is-open");
  m.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".modal.is-open")) document.body.style.overflow = "";
}

function statusBadge(status) {
  const s = STATUSES[status] || STATUSES.new;
  return (
    '<span class="status-badge" style="color:' + s.color + ";background:" + s.bg + '">' +
    "<i></i>" + s.label + "</span>"
  );
}

function orderItemsCount(order) {
  return (order.items || []).reduce(function (s, i) { return s + i.qty; }, 0);
}

function categoryLabel(id) {
  const c = (DASH.categories || []).find(function (x) { return x.id === id; });
  if (c) return c.name;
  const c2 = STORE_DATA.categories.find(function (x) { return x.id === id; });
  return c2 ? c2.name : id;
}

function bindStore() {
  const s = DB.settings();
  qsa("[data-bind='storeName']").forEach(function (el) { el.textContent = s.storeName; });
  document.title = "لوحة تحكم " + s.storeName;
}

function errText(err, fallback) {
  if (!err) return fallback;
  const m = err.message || String(err);
  if (m.toLowerCase().indexOf("failed to fetch") !== -1) return "النت فصل — جرّب تاني";
  if (m.toLowerCase().indexOf("jwt") !== -1 || m.indexOf("row-level security") !== -1) {
    return "الصلاحية رفضت العملية — اتأكد إن الحساب أدمن";
  }
  return m || fallback;
}

/* ---------------- شاشات الدخول ---------------- */
function showAuthPanel(which, data) {
  document.getElementById("auth-screen").style.display = "grid";
  document.getElementById("dash-app").hidden = true;
  ["auth-login", "auth-sent", "auth-denied", "auth-offline"].forEach(function (id) {
    document.getElementById(id).hidden = id !== "auth-" + which;
  });
  if (which === "sent" && data) {
    document.getElementById("sent-email").textContent = data.email || "";
  }
  if (which === "denied" && data) {
    document.getElementById("denied-email").textContent = data.email || "";
  }
}

function hideAuthScreen() {
  document.getElementById("auth-screen").style.display = "none";
  document.getElementById("dash-app").hidden = false;
}

/* ---------------- تحميل البيانات ---------------- */
async function loadSettings() {
  const res = await sb.from("store_settings").select("*").eq("id", 1).maybeSingle();
  if (res.error) throw res.error;
  DASH.settings = mapSettingsRow(res.data) || {};
  LIVE.settings = DASH.settings;
}

async function loadCatalogue() {
  const [catRes, prodRes] = await Promise.all([
    sb.from("categories").select("*").order("sort_order", { ascending: true }),
    sb.from("products").select("*").order("sort_order", { ascending: true }),
  ]);
  if (prodRes.error) throw prodRes.error;
  DASH.categories = (catRes.data || []).map(function (c) { return { id: c.id, name: c.name }; });
  DASH.products = (prodRes.data || []).map(mapProductRow);
  LIVE.categories = DASH.categories;
  LIVE.products = DASH.products;
}

async function loadOrders() {
  const res = await sb
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (res.error) throw res.error;
  const rows = res.data || [];
  let items = [];
  let events = [];
  if (rows.length) {
    const ids = rows.map(function (r) { return r.id; });
    const [iRes, eRes] = await Promise.all([
      sb.from("order_items").select("*").in("order_id", ids),
      sb.from("order_events").select("*").in("order_id", ids),
    ]);
    items = iRes.data || [];
    events = eRes.data || [];
  }
  const byOrder = {};
  items.forEach(function (i) { (byOrder[i.order_id] = byOrder[i.order_id] || []).push(i); });
  const evByOrder = {};
  events.forEach(function (e) { (evByOrder[e.order_id] = evByOrder[e.order_id] || []).push(e); });
  Object.keys(evByOrder).forEach(function (k) {
    evByOrder[k].sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
  });

  DASH.orders = rows.map(function (r) {
    return mapOrderRow(r, byOrder[r.id], evByOrder[r.id]);
  });
}

async function loadAll() {
  await loadSettings();
  await loadCatalogue();
  await loadOrders();
}

async function refreshData(silent) {
  try {
    await loadAll();
    renderAll();
    if (!silent) toast("تم تحديث البيانات");
  } catch (e) {
    if (!silent) toast(errText(e, "مش قادر أجيب البيانات"), "bad");
    else console.warn("refresh failed", e);
  }
}

/* ---------------- نظرة عامة ---------------- */
function renderOverview() {
  const orders = DASH.orders;
  const products = DASH.products;
  const active = orders.filter(function (o) { return o.status !== "cancelled"; });
  const revenue = active.reduce(function (s, o) { return s + o.total; }, 0);
  const newCount = orders.filter(function (o) { return o.status === "new"; }).length;
  const avg = active.length ? revenue / active.length : 0;

  document.getElementById("kpis").innerHTML =
    kpi("إجمالي الطلبات", orders.length, "طلب", "chart", "info") +
    kpi("إجمالي المبيعات", money(revenue), "بدون الطلبات الملغية", "card", "") +
    kpi("طلبات جديدة", newCount, "محتاجة تأكيد", "box", "warn") +
    kpi("متوسط قيمة الطلب", money(avg), "محسوب على " + active.length + " طلب", "chart", "ok");

  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const start = today.getTime() - i * 86400000;
    const end = start + 86400000;
    const count = orders.filter(function (o) { return o.createdAt >= start && o.createdAt < end; }).length;
    days.push({ start: start, count: count });
  }
  const max = Math.max.apply(null, days.map(function (d) { return d.count; }).concat([1]));
  document.getElementById("chart").innerHTML =
    '<div class="chart__bars">' +
    days.map(function (d) {
      const h = Math.max(6, Math.round((d.count / max) * 100));
      return (
        '<div class="chart__col">' +
          '<div class="chart__bar" style="height:' + h + '%" title="' + d.count + ' طلب"><span>' + d.count + "</span></div>" +
          '<span class="chart__label">' + AR_DAYS[new Date(d.start).getDay()] + "</span>" +
        "</div>"
      );
    }).join("") +
    "</div>";
  document.getElementById("chart-total").textContent =
    days.reduce(function (s, d) { return s + d.count; }, 0) + " طلب في آخر 7 أيام";

  const recent = orders.slice(0, 5);
  document.getElementById("recent-orders").innerHTML = recent.length
    ? recent.map(function (o) {
        return (
          '<div class="mini-line" style="padding:12px 20px;cursor:pointer" data-order="' + o.id + '">' +
            '<div class="mini-line__img" style="background:linear-gradient(135deg,#7c3aed,#0e7490)">' + icon("box", 18) + "</div>" +
            '<div class="mini-line__name">' + escapeHtml(o.customer.name) +
              '<div class="mini-line__qty">' + escapeHtml(o.number) + " · " + timeAgo(o.createdAt) + "</div></div>" +
            '<div style="text-align:end"><strong style="display:block;font-size:13px">' + money(o.total) + "</strong>" +
              statusBadge(o.status) + "</div>" +
          "</div>"
        );
      }).join("")
    : '<div style="padding:34px;text-align:center;color:var(--muted)">مفيش طلبات لسه</div>';

  renderTopProducts(products);
  renderLowStock(products);
  document.getElementById("nav-orders-count").textContent = newCount + DASH.unread;
}

function kpi(label, value, sub, iconName, tone) {
  return (
    '<div class="kpi">' +
      '<div class="kpi__top"><span class="kpi__label">' + label + "</span>" +
        '<span class="kpi__ico' + (tone ? " kpi__ico--" + tone : "") + '">' + icon(iconName, 18) + "</span></div>" +
      '<div class="kpi__value">' + value + "</div>" +
      '<div class="kpi__sub">' + sub + "</div>" +
    "</div>"
  );
}

function renderTopProducts(products) {
  const host = document.getElementById("top-products");
  const top = products.slice().sort(function (a, b) { return (b.sold || 0) - (a.sold || 0); }).slice(0, 5);
  const max = Math.max.apply(null, top.map(function (p) { return p.sold || 0; }).concat([1]));
  host.innerHTML = top.length
    ? top.map(function (p) {
        const pct = Math.round(((p.sold || 0) / max) * 100);
        return (
          '<div style="padding:12px 20px;border-bottom:1px solid #f1f4f9">' +
            '<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px">' +
              '<span class="cell-strong">' + escapeHtml(p.name) + "</span>" +
              '<span class="cell-sub">' + (p.sold || 0) + " قطعة</span>" +
            "</div>" +
            '<div style="height:6px;background:#eef2f7;border-radius:99px;margin-top:8px;overflow:hidden">' +
              '<div style="height:100%;width:' + pct + '%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#0e7490)"></div>' +
            "</div>" +
          "</div>"
        );
      }).join("")
    : '<div style="padding:30px;text-align:center;color:var(--muted)">مفيش بيانات</div>';
}

function renderLowStock(products) {
  const host = document.getElementById("low-stock");
  const low = products.filter(function (p) { return Number(p.stock) <= 5; })
    .sort(function (a, b) { return a.stock - b.stock; });
  host.innerHTML = low.length
    ? low.slice(0, 6).map(function (p) {
        return (
          '<div class="mini-line" style="padding:11px 20px">' +
            '<div class="mini-line__name">' + escapeHtml(p.name) +
              '<div class="mini-line__qty">' + escapeHtml(categoryLabel(p.category)) + "</div></div>" +
            '<span class="pill ' + (Number(p.stock) === 0 ? "pill--bad" : "pill--warn") + '">' +
              (Number(p.stock) === 0 ? "نفد" : p.stock + " قطعة") + "</span>" +
            '<button class="btn btn--ghost btn--sm" data-edit-product="' + p.id + '">تعديل</button>' +
          "</div>"
        );
      }).join("")
    : '<div style="padding:30px;text-align:center;color:var(--muted)">كل المنتجات مخزونها كويس</div>';
}

/* ---------------- الطلبات ---------------- */
function filteredOrders() {
  let list = DASH.orders;
  if (DASH.status !== "all") list = list.filter(function (o) { return o.status === DASH.status; });
  const q = DASH.query.trim().toLowerCase();
  if (q) {
    list = list.filter(function (o) {
      return (
        String(o.number).toLowerCase().indexOf(q) !== -1 ||
        o.customer.name.toLowerCase().indexOf(q) !== -1 ||
        String(o.customer.phone).indexOf(q) !== -1 ||
        (o.customer.gov || "").toLowerCase().indexOf(q) !== -1
      );
    });
  }
  return list;
}

function renderOrders() {
  const all = DASH.orders;
  const counts = { all: all.length };
  STATUS_ORDER.forEach(function (s) {
    counts[s] = all.filter(function (o) { return o.status === s; }).length;
  });

  document.getElementById("status-filters").innerHTML =
    '<button class="chip' + (DASH.status === "all" ? " is-active" : "") + '" data-status="all">الكل (' + counts.all + ")</button>" +
    STATUS_ORDER.map(function (s) {
      return '<button class="chip' + (DASH.status === s ? " is-active" : "") + '" data-status="' + s + '">' +
        STATUSES[s].label + " (" + (counts[s] || 0) + ")</button>";
    }).join("");

  const list = filteredOrders();
  const body = document.getElementById("orders-body");
  body.innerHTML = list.length
    ? list.map(function (o) {
        const st = STATUSES[o.status] || STATUSES.new;
        return (
          '<tr data-order-row="' + o.id + '">' +
            '<td><span class="cell-strong">' + escapeHtml(o.number) + "</span>" +
              '<div class="cell-sub">' + escapeHtml(PAYMENTS[o.payment] || o.payment || "") + "</div></td>" +
            "<td>" + escapeHtml(o.customer.name) +
              '<div class="cell-sub" dir="ltr" style="text-align:start">' + escapeHtml(o.customer.phone) + "</div></td>" +
            "<td>" + escapeHtml(o.customer.gov || "—") + "</td>" +
            '<td><span class="cell-strong">' + orderItemsCount(o) + "</span> قطعة" +
              '<div class="cell-sub">' + escapeHtml(o.items[0] ? o.items[0].name.slice(0, 26) : "") +
              (o.items.length > 1 ? " +" + (o.items.length - 1) : "") + "</div></td>" +
            '<td><span class="cell-strong">' + money(o.total) + "</span></td>" +
            "<td>" + fmtDate(o.createdAt) + '<div class="cell-sub">' + fmtTime(o.createdAt) + "</div></td>" +
            '<td><select class="status-select" data-status-change="' + o.id + '" ' +
              'style="color:' + st.color + ";border-color:" + st.color + '22;background:' + st.bg + '">' +
              STATUS_ORDER.map(function (s) {
                return '<option value="' + s + '"' + (s === o.status ? " selected" : "") + ">" + STATUSES[s].label + "</option>";
              }).join("") +
            "</select></td>" +
            '<td><div class="row-actions"><button class="btn btn--ghost btn--sm" data-order="' + o.id + '">تفاصيل</button></div></td>' +
          "</tr>"
        );
      }).join("")
    : '<tr><td colspan="8" style="padding:44px;text-align:center;color:var(--muted)">مفيش طلبات مطابقة للفلتر ده</td></tr>';

  document.getElementById("nav-orders-count").textContent = (counts.new || 0) + DASH.unread;
}

function openOrder(id) {
  const order = DASH.orders.find(function (o) { return o.id === id; });
  if (!order) return;
  const timeline = (order.history || []).slice().reverse();

  document.getElementById("order-modal-content").innerHTML =
    '<div class="order-detail">' +
      '<div class="od__head">' +
        "<div><h3>طلب " + escapeHtml(order.number) + "</h3>" +
          '<div class="cell-sub">' + fmtDateTime(order.createdAt) + " · " +
          escapeHtml(PAYMENTS[order.payment] || order.payment || "") + "</div></div>" +
        "<div>" + statusBadge(order.status) + "</div>" +
      "</div>" +
      '<div class="od__body">' +
        '<div class="od__section"><h4>' + icon("pin", 15) + " بيانات العميل</h4>" +
          '<div class="info-grid">' +
            '<div class="info-item"><small>الاسم</small><strong>' + escapeHtml(order.customer.name) + "</strong></div>" +
            '<div class="info-item"><small>الموبايل</small><strong dir="ltr" style="display:block;text-align:end">' + escapeHtml(order.customer.phone) + "</strong></div>" +
            '<div class="info-item"><small>المحافظة</small><strong>' + escapeHtml(order.customer.gov || "—") + "</strong></div>" +
            '<div class="info-item"><small>طريقة الدفع</small><strong>' + escapeHtml(PAYMENTS[order.payment] || order.payment || "—") + "</strong></div>" +
            '<div class="info-item" style="grid-column:1/-1"><small>العنوان</small><strong>' + escapeHtml(order.customer.address || "—") + "</strong></div>" +
            (order.customer.notes
              ? '<div class="info-item" style="grid-column:1/-1"><small>ملاحظات</small><strong>' + escapeHtml(order.customer.notes) + "</strong></div>"
              : "") +
          "</div></div>" +

        '<div class="od__section"><h4>' + icon("box", 15) + " المنتجات (" + orderItemsCount(order) + " قطعة)</h4>" +
          (order.items.length
            ? order.items.map(function (item) {
                const p = DASH.products.find(function (x) { return x.id === item.productId; }) || {};
                const visual = Object.assign({}, p, { image: p.image || item.image || "" });
                const line = item.lineTotal || item.qty * item.price;
                return (
                  '<div class="od-item">' +
                    '<div class="od-item__img" style="background:' + gradientOf(visual) + '">' + mediaInner(visual, 20) + "</div>" +
                    "<div>" + escapeHtml(item.name) + '<div class="cell-sub"><bdi dir="ltr">' +
                      item.qty + " × " + moneyPlain(item.price) + "</bdi> " + DB.settings().currency + "</div></div>" +
                    "<strong>" + money(line) + "</strong>" +
                  "</div>"
                );
              }).join("")
            : '<div class="cell-sub">مفيش بنود مسجلة للطلب ده</div>') +
        "</div>" +

        '<div class="od__section"><div class="od__totals">' +
          '<div class="sum-row"><span>الإجمالي الفرعي</span><span>' + money(order.subtotal) + "</span></div>" +
          (order.discount ? '<div class="sum-row"><span>الخصم</span><span>-' + money(order.discount) + "</span></div>" : "") +
          '<div class="sum-row"><span>الشحن</span><span>' + (order.shipping === 0 ? '<span class="free-tag">مجاني</span>' : money(order.shipping)) + "</span></div>" +
          '<div class="sum-row sum-row--total"><span>الإجمالي</span><span>' + money(order.total) + "</span></div>" +
        "</div></div>" +

        '<div class="od__section"><h4>' + icon("clock", 15) + " حالة الطلب</h4>" +
          '<div class="status-actions" style="margin-bottom:16px">' +
            STATUS_ORDER.map(function (s) {
              return '<button data-set-status="' + order.id + '" data-status="' + s + '"' +
                (s === order.status ? ' class="is-current"' : "") + ">" + STATUSES[s].label + "</button>";
            }).join("") +
          "</div>" +
          '<div class="timeline">' +
            (timeline.length
              ? timeline.map(function (h) {
                  return '<div class="timeline__row"><span class="timeline__dot is-on"></span>' +
                    '<div class="timeline__text"><strong>' + (STATUSES[h.status] ? STATUSES[h.status].label : h.status) + "</strong>" +
                    "<small>" + fmtDateTime(h.at) + (h.note ? " · " + escapeHtml(h.note) : "") + "</small></div></div>";
                }).join("")
              : '<div class="cell-sub">مفيش سجل حالات</div>') +
          "</div>" +
        "</div>" +
      "</div>" +
    "</div>";

  openModal("order-modal");
}

async function setOrderStatus(orderId, status) {
  const order = DASH.orders.find(function (o) { return o.id === orderId; });
  if (!order || order.status === status) return;

  const upd = await sb.from("orders").update({ status: status }).eq("id", orderId);
  if (upd.error) {
    toast(errText(upd.error, "مش قادر أعدّل حالة الطلب"), "bad");
    renderOrders();
    return;
  }
  const ev = await sb.from("order_events").insert({
    order_id: orderId,
    status: status,
    note: null,
    actor: DASH.user ? DASH.user.email : "dashboard",
  });
  if (ev.error) {
    toast("اتغيرت الحالة بس السجل مش اتكتب: " + errText(ev.error, ""), "bad");
  }

  order.status = status;
  order.history = order.history || [];
  order.history.push({ status: status, at: Date.now(), note: "" });

  renderOrders();
  renderOverview();
  if (document.getElementById("order-modal").classList.contains("is-open")) openOrder(orderId);
  toast("تم تحديث حالة الطلب إلى «" + STATUSES[status].label + "»");
}

function renderAll() {
  renderOverview();
  renderOrders();
  renderProductsTable();
  fillSettings();
  bindStore();
  if (DASH.user) {
    const acc = document.getElementById("account-email");
    if (acc) acc.textContent = DASH.user.email || "";
    const su = document.getElementById("sidebar-user");
    if (su) su.innerHTML = icon("mail", 14) + "<span dir='ltr'>" + escapeHtml(DASH.user.email || "") + "</span>";
  }
}

/* ---------------- المنتجات ---------------- */
function renderProductsTable() {
  const products = DASH.products;
  const low = products.filter(function (p) { return Number(p.stock) <= 5; }).length;
  document.getElementById("products-sub").textContent =
    products.length + " منتج · " + low + " منتج مخزونه قليل";

  document.getElementById("products-body").innerHTML = products.length
    ? products.map(function (p) {
        return (
          '<tr>' +
            '<td><div style="display:flex;align-items:center;gap:10px">' +
              '<span class="thumb" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#fff;background:' + gradientOf(p) + '">' +
                mediaInner(p, 18) + "</span>" +
              '<div><span class="cell-strong">' + escapeHtml(p.name) + "</span>" +
                '<div class="cell-sub">' + escapeHtml((p.desc || "").slice(0, 42)) + "</div></div>" +
            "</div></td>" +
            "<td>" + escapeHtml(categoryLabel(p.category)) + "</td>" +
            '<td><span class="cell-strong">' + money(p.price) + "</span>" +
              (p.oldPrice > p.price ? '<div class="cell-sub"><del>' + money(p.oldPrice) + "</del></div>" : "") + "</td>" +
            '<td><span class="pill ' + (Number(p.stock) <= 5 ? "pill--bad" : "pill--ok") + '">' + p.stock + " قطعة</span></td>" +
            '<td><span class="cell-strong">' + (p.sold || 0) + "</span> قطعة</td>" +
            '<td><div class="row-actions">' +
              '<button class="btn btn--ghost btn--sm" data-edit-product="' + p.id + '">تعديل</button>' +
              '<button class="btn btn--ghost btn--sm" data-del-product="' + p.id + '" style="color:#b91c1c">حذف</button>' +
            "</div></td>" +
          "</tr>"
        );
      }).join("")
    : '<tr><td colspan="6" style="padding:40px;text-align:center;color:var(--muted)">مفيش منتجات — ابدأ بإضافة منتج</td></tr>';
}

/* رفع صورة المنتج على Supabase Storage */
async function uploadProductImage(dataUrl, productId) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const path = "products/" + (productId || "new-" + Date.now()) + "-" + Date.now() + ".jpg";
  const up = await sb.storage.from(CFG.bucket || "product-images").upload(path, blob, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (up.error) throw new Error(up.error.message);
  const pub = sb.storage.from(CFG.bucket || "product-images").getPublicUrl(path);
  return pub.data.publicUrl;
}

function openProductForm(productId) {
  const p = productId ? DASH.products.find(function (x) { return x.id === productId; }) : null;
  const isEdit = !!p;
  const data = p || {
    name: "", category: (DASH.categories[0] || {}).id || "audio", price: "", oldPrice: "",
    stock: 10, icon: "box", desc: "", features: [], colors: ["#7c3aed", "#0e7490"],
    image: "", sold: 0,
  };
  // kind: url | file — لو file بنرفعها على التخزين وقت الحفظ
  let pending = { kind: "url", value: data.image || "" };

  document.getElementById("product-form-content").innerHTML =
    '<div style="padding:28px 28px 26px">' +
      '<h3 style="font-size:19px">' + (isEdit ? "تعديل منتج" : "إضافة منتج جديد") + "</h3>" +
      '<p class="hint" style="color:var(--muted);font-size:13px;margin-top:4px">التعديل بيظهر في المتجر بعد الحفظ مباشرة.</p>' +
      '<form id="product-form" style="margin-top:18px">' +
        '<div class="form-grid">' +
          '<div class="field field--full"><label>اسم المنتج</label><input name="name" value="' + escapeHtml(data.name) + '" required></div>' +
          '<div class="field"><label>القسم</label><select name="category">' +
            DASH.categories.map(function (c) {
              return '<option value="' + c.id + '"' + (c.id === data.category ? " selected" : "") + ">" + escapeHtml(c.name) + "</option>";
            }).join("") +
          "</select></div>" +
          '<div class="field"><label>الأيقونة</label><select name="icon">' +
            ["headphones","earbuds","watch","keyboard","mouse","speaker","powerbank","charger","hub","stand","ssd","webcam","controller","ringlight","bulb","box"].map(function (i) {
              return '<option value="' + i + '"' + (i === data.icon ? " selected" : "") + ">" + i + "</option>";
            }).join("") +
          "</select></div>" +
          '<div class="field"><label>السعر (ج.م)</label><input name="price" type="number" min="1" step="1" value="' + data.price + '" required></div>' +
          '<div class="field"><label>السعر قبل الخصم</label><input name="oldPrice" type="number" min="0" step="1" value="' + (data.oldPrice || "") + '"></div>' +
          '<div class="field"><label>المخزون</label><input name="stock" type="number" min="0" step="1" value="' + data.stock + '"></div>' +
          '<div class="field"><label>عدد المبيعات</label><input name="sold" type="number" min="0" step="1" value="' + (data.sold || 0) + '"></div>' +
          '<div class="field"><label>لون الخلفية 1</label><input name="colorA" type="color" value="' + (data.colors ? data.colors[0] : "#7c3aed") + '" style="height:44px;padding:4px"></div>' +
          '<div class="field"><label>لون الخلفية 2</label><input name="colorB" type="color" value="' + (data.colors ? data.colors[1] : "#0e7490") + '" style="height:44px;padding:4px"></div>' +
          '<div class="field field--full">' +
            "<label>صورة المنتج (اختياري)</label>" +
            '<div class="img-pick">' +
              '<div class="img-pick__preview" id="img-preview" style="background:' + gradientOf(data) + '">' +
                mediaInner(Object.assign({}, data, { image: pending.value }), 40) + "</div>" +
              '<div class="img-pick__side">' +
                '<div class="img-pick__row">' +
                  '<label class="btn btn--ghost btn--sm" for="img-file">' + icon("plus", 15) + " اختيار صورة من الجهاز</label>" +
                  '<input type="file" id="img-file" accept="image/*" hidden>' +
                  '<button type="button" class="btn btn--ghost btn--sm" id="img-remove">حذف الصورة</button>' +
                "</div>" +
                '<div class="img-pick__row">' +
                  '<input id="img-url" type="text" placeholder="أو الصق لينك صورة https://...">' +
                  '<button type="button" class="btn btn--soft btn--sm" id="img-url-apply">استخدام</button>' +
                "</div>" +
                '<p class="img-pick__hint" id="img-hint">' + (pending.value
                  ? "في صورة متسجلة للمنتج ده."
                  : "لو مفيش صورة، المنتج بيظهر بالأيقونة واللون زي دلوقتي.") + "</p>" +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="field field--full"><label>الوصف</label><textarea name="desc">' + escapeHtml(data.desc || "") + "</textarea></div>" +
          '<div class="field field--full"><label>المميزات (كل ميزة في سطر)</label><textarea name="features">' + escapeHtml((data.features || []).join("\n")) + "</textarea></div>" +
        "</div>" +
        '<div style="display:flex;gap:10px;margin-top:20px">' +
          '<button type="submit" class="btn btn--primary">' + (isEdit ? "حفظ التعديلات" : "إضافة المنتج") + "</button>" +
          '<button type="button" class="btn btn--ghost" data-close="product-form-modal">إلغاء</button>' +
        "</div>" +
      "</form>" +
    "</div>";

  const form = document.getElementById("product-form");
  const previewEl = document.getElementById("img-preview");
  const hintEl = document.getElementById("img-hint");
  const urlInput = document.getElementById("img-url");

  function refreshPreview() {
    previewEl.innerHTML = mediaInner(Object.assign({}, data, { image: pending.value }), 40);
  }

  document.getElementById("img-file").addEventListener("change", function () {
    const file = this.files && this.files[0];
    if (!file) return;
    if (file.type.indexOf("image/") !== 0) {
      toast("الملف لازم يكون صورة (JPG أو PNG)", "bad");
      return;
    }
    hintEl.textContent = "بيتم تجهيز الصورة...";
    downscaleImage(file, 900, 0.82).then(function (out) {
      pending = { kind: "file", value: out.dataUrl };
      refreshPreview();
      hintEl.textContent = "تم تجهيز الصورة: " + out.width + "×" + out.height +
        " — حوالي " + Math.max(1, Math.round(out.bytes / 1024)) + " كيلوبايت (هتترفع وقت الحفظ)";
      urlInput.value = "";
    }).catch(function () {
      hintEl.textContent = "مش قادر أقرأ الصورة دي — جرّب صورة تانية.";
      toast("مش قادر أقرأ الصورة دي", "bad");
    });
  });

  document.getElementById("img-url-apply").addEventListener("click", function () {
    const v = urlInput.value.trim();
    if (!v) { toast("الصق لينك الصورة الأول", "bad"); return; }
    pending = { kind: "url", value: v };
    refreshPreview();
    hintEl.textContent = "بيستخدم صورة من لينك خارجي — لازم اللينك يفضل شغال عشان الصورة تظهر.";
  });

  document.getElementById("img-remove").addEventListener("click", function () {
    pending = { kind: "url", value: "" };
    urlInput.value = "";
    document.getElementById("img-file").value = "";
    refreshPreview();
    hintEl.textContent = "اتشالت الصورة — المنتج هيرجع للأيقونة واللون.";
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    const values = {
      name: form.name.value.trim(),
      category: form.category.value,
      icon: form.icon.value,
      price: Number(form.price.value) || 0,
      oldPrice: Number(form.oldPrice.value) || 0,
      stock: Number(form.stock.value) || 0,
      sold: Number(form.sold.value) || 0,
      desc: form.desc.value.trim(),
      features: form.features.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean),
      colors: [form.colorA.value, form.colorB.value],
    };
    if (!values.name || values.price <= 0) {
      toast("اكتب اسم المنتج وسعر أكبر من صفر", "bad");
      return;
    }

    const btn = form.querySelector("button[type=submit]");
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "بيتم الحفظ...";

    try {
      let imageUrl = pending.value;
      if (pending.kind === "file" && pending.value) {
        btn.textContent = "بيتم رفع الصورة...";
        imageUrl = await uploadProductImage(pending.value, productId || null);
      }

      const payload = {
        name: values.name,
        category_id: values.category,
        price: values.price,
        old_price: values.oldPrice || null,
        stock: values.stock,
        sold: values.sold,
        icon: values.icon,
        colors: values.colors,
        description: values.desc,
        features: values.features,
        image_url: imageUrl || null,
        is_active: true,
      };

      if (isEdit) {
        const res = await sb.from("products").update(payload).eq("id", productId);
        if (res.error) throw res.error;
        toast("تم حفظ تعديلات المنتج");
      } else {
        payload.id = "p_" + Date.now();
        const res = await sb.from("products").insert(payload);
        if (res.error) throw res.error;
        toast("تمت إضافة المنتج للمتجر");
      }

      await loadCatalogue();
      renderProductsTable();
      renderOverview();
      closeModal("product-form-modal");
    } catch (err) {
      toast(errText(err, "مش قادر أحفظ المنتج"), "bad");
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });

  openModal("product-form-modal");
}

async function deleteProduct(productId) {
  const p = DASH.products.find(function (x) { return x.id === productId; });
  if (!p) return;
  if (!confirm("هتحذف «" + p.name + "» من المتجر نهائيًا. متأكد؟")) return;
  const res = await sb.from("products").delete().eq("id", productId);
  if (res.error) { toast(errText(res.error, "مش قادر أحذف المنتج"), "bad"); return; }
  await loadCatalogue();
  renderProductsTable();
  renderOverview();
  toast("تم حذف المنتج");
}

/* ---------------- الإعدادات ---------------- */
function fillSettings() {
  const s = DB.settings();
  const form = document.getElementById("settings-form");
  ["storeName", "tagline", "currency", "phone", "email", "hours", "shipping", "freeShippingOver", "address"].forEach(function (k) {
    if (form[k]) form[k].value = s[k] == null ? "" : s[k];
  });
}

function settingsFieldError(name, on) {
  const box = document.querySelector('#settings-form [data-field="' + name + '"]');
  if (box) box.classList.toggle("has-error", !!on);
}
function validStorePhone(raw) {
  let v = String(raw || "").replace(/[\s\-()]/g, "");
  if (v.startsWith("+20")) v = "0" + v.slice(3);
  else if (v.startsWith("0020")) v = "0" + v.slice(4);
  return /^[0-9]{8,15}$/.test(v) ? v : null;
}
function validEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || "").trim());
}

async function saveSettings(form) {
  const phone = validStorePhone(form.phone.value);
  const email = validEmail(form.email.value);
  let ok = true;
  settingsFieldError("phone", !phone); if (!phone) ok = false;
  settingsFieldError("email", !email); if (!email) ok = false;
  if (!ok) {
    const firstBad = form.querySelector(".field.has-error input");
    if (firstBad) firstBad.focus();
    toast("راجع الحقول المعلّمة بالأحمر قبل الحفظ", "bad");
    return;
  }

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "بيتم الحفظ...";
  try {
    const res = await sb.from("store_settings").update({
      store_name: form.storeName.value.trim() || "متجري",
      tagline: form.tagline.value.trim(),
      currency: form.currency.value.trim() || "ج.م",
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      hours: form.hours.value.trim(),
      shipping_fee: Number(form.shipping.value) || 0,
      free_shipping_threshold: Number(form.freeShippingOver.value) || 0,
      address: form.address.value.trim(),
    }).eq("id", 1);
    if (res.error) throw res.error;
    await loadSettings();
    bindStore();
    fillSettings();
    toast("تم حفظ إعدادات المتجر");
  } catch (err) {
    toast(errText(err, "مش قادر أحفظ الإعدادات"), "bad");
  } finally {
    btn.disabled = false;
    btn.textContent = "حفظ الإعدادات";
  }
}

/* ---------------- التصدير والنسخ الاحتياطي ---------------- */
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type: type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}

function stamp() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function exportCsv() {
  const rows = [
    ["رقم الطلب", "التاريخ", "الاسم", "الموبايل", "المحافظة", "العنوان", "المنتجات", "الإجمالي", "الدفع", "الحالة"],
  ];
  DASH.orders.forEach(function (o) {
    rows.push([
      o.number, fmtDateTime(o.createdAt), o.customer.name, o.customer.phone, o.customer.gov,
      o.customer.address, o.items.map(function (i) { return i.name + " ×" + i.qty; }).join(" | "),
      o.total, PAYMENTS[o.payment] || o.payment || "", STATUSES[o.status] ? STATUSES[o.status].label : o.status,
    ]);
  });
  const csv = "\uFEFF" + rows.map(function (r) {
    return r.map(function (cell) { return '"' + String(cell == null ? "" : cell).replace(/"/g, '""') + '"'; }).join(",");
  }).join("\r\n");
  downloadFile("orders-" + stamp() + ".csv", csv, "text/csv;charset=utf-8");
  toast("تم تصدير " + DASH.orders.length + " طلب لملف CSV");
}

function exportBackup() {
  const payload = {
    app: "techzone-store",
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: DASH.settings,
    products: DASH.products,
    orders: DASH.orders,
  };
  downloadFile("techzone-backup-" + stamp() + ".json", JSON.stringify(payload, null, 2), "application/json");
  toast("تم تنزيل نسخة JSON فيها " + payload.products.length + " منتج و" + payload.orders.length + " طلب");
}

async function importBackup(file) {
  const text = await file.text();
  let data;
  try { data = JSON.parse(text); } catch (e) { toast("الملف مش JSON صالح", "bad"); return; }
  const hasProducts = data && Array.isArray(data.products);
  const hasSettings = data && data.settings && typeof data.settings === "object";
  if (!hasProducts && !hasSettings) { toast("الملف ده مش نسخة احتياطية من المتجر", "bad"); return; }
  if (!confirm("الاسترجاع هيرفع المنتجات والإعدادات من الملف على قاعدة البيانات. متأكد؟")) return;

  try {
    if (hasSettings) {
      const s = data.settings;
      const res = await sb.from("store_settings").update({
        store_name: s.storeName || "متجري",
        tagline: s.tagline || "",
        currency: s.currency || "ج.م",
        phone: s.phone || "",
        email: s.email || "",
        hours: s.hours || "",
        shipping_fee: Number(s.shipping) || 0,
        free_shipping_threshold: Number(s.freeShippingOver) || 0,
        address: s.address || "",
      }).eq("id", 1);
      if (res.error) throw res.error;
    }
    if (hasProducts) {
      const rows = data.products.map(function (p) {
        return {
          id: p.id, name: p.name, category_id: p.category, price: p.price,
          old_price: p.oldPrice || null, stock: p.stock, sold: p.sold || 0,
          icon: p.icon || "box", colors: p.colors || ["#7c3aed", "#0e7490"],
          description: p.desc || "", features: p.features || [],
          image_url: p.image || null, is_active: true,
        };
      });
      const res = await sb.from("products").upsert(rows);
      if (res.error) throw res.error;
    }
    await loadAll();
    renderAll();
    toast("تم الاسترجاع من الملف");
  } catch (err) {
    toast(errText(err, "مش قادر أسترجع من الملف"), "bad");
  }
}

/* ============================================================
   التنبيهات — كل قنوات الإشعارات في مكان واحد
   عشان نضيف قناة تانية بعدين (تليجرام مثلًا) بنضيف عنصر في
   Notify.channels بس، ومش بنلمس باقي الكود.
   ============================================================ */
const Notify = {
  muted: false,
  audio: null,
  channels: [],

  init: function () {
    this.muted = LS.get("tz.muted", false) === true;
    this.channels = [this.dashboardChannel];
    this.updateButton();
  },

  dispatch: function (event, payload) {
    this.channels.forEach(function (ch) {
      try { ch.call(Notify, event, payload); } catch (e) { console.warn("notify channel failed", e); }
    });
  },

  /* القناة الحالية: توست + صوت جوه اللوحة */
  dashboardChannel: function (event, payload) {
    if (event !== "order.created") return;
    Notify.showOrderToast(payload);
    Notify.sound();
  },

  showOrderToast: function (order) {
    let host = document.getElementById("toasts");
    if (!host) return;
    const node = document.createElement("div");
    node.className = "toast toast--order";
    node.innerHTML =
      '<span class="toast__ico">' + icon("box", 18) + "</span>" +
      "<span><b>طلب جديد " + escapeHtml(order.number) + "</b>" +
      "<small>" + escapeHtml(order.customer.name) + " — " + money(order.total) + "</small></span>";
    node.addEventListener("click", function () {
      setView("orders");
      openOrder(order.id);
      node.remove();
    });
    host.appendChild(node);
    requestAnimationFrame(function () { node.classList.add("is-in"); });
    setTimeout(function () {
      node.classList.remove("is-in");
      setTimeout(function () { node.remove(); }, 250);
    }, 9000);
  },

  sound: function () {
    if (this.muted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.audio = this.audio || new Ctx();
      const ctx = this.audio;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;
      [880, 1174.66].forEach(function (freq, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t = now + i * 0.12;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.045, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } catch (e) {}
  },

  setMuted: function (v) {
    this.muted = !!v;
    LS.set("tz.muted", this.muted);
    this.updateButton();
  },

  updateButton: function () {
    const btn = document.getElementById("mute-btn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", this.muted ? "true" : "false");
    btn.classList.toggle("is-muted", this.muted);
    btn.title = this.muted ? "الصوت مقفول — دوس للتشغيل" : "الصوت شغال — دوس للقفل";
  },
};

/* ============================================================
   التحديث المباشر (Realtime)
   ============================================================ */
function setLiveState(state) {
  DASH.live = state === "live";
  const pill = document.getElementById("live-pill");
  const text = document.getElementById("live-text");
  if (!pill || !text) return;
  pill.classList.remove("is-live", "is-offline", "is-connecting");
  if (state === "live") { pill.classList.add("is-live"); text.textContent = "مباشر"; }
  else if (state === "offline") { pill.classList.add("is-offline"); text.textContent = "غير متصل"; }
  else { pill.classList.add("is-connecting"); text.textContent = "بيتصل..."; }
}

function subscribeOrders() {
  if (!sb) return;
  if (DASH.channel) {
    try { sb.removeChannel(DASH.channel); } catch (e) {}
    DASH.channel = null;
  }
  setLiveState("connecting");
  DASH.channel = sb
    .channel("orders-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, function (p) {
      onNewOrder(p.new);
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, function (p) {
      onOrderUpdated(p.new);
    })
    .subscribe(function (status) {
      if (status === "SUBSCRIBED") {
        DASH.retryDelay = 4000;
        setLiveState("live");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setLiveState("offline");
        scheduleReconnect();
      } else {
        setLiveState("connecting");
      }
    });
}

function scheduleReconnect() {
  if (DASH.retryTimer) return;
  DASH.retryTimer = setTimeout(function () {
    DASH.retryTimer = null;
    if (!sb || !DASH.booted) return;
    subscribeOrders();
    // بنجيب الطلبات تاني عشان نلحق أي حاجة فاتت أثناء الانقطاع
    refreshData(true);
    DASH.retryDelay = Math.min(DASH.retryDelay * 1.6, 60000);
  }, DASH.retryDelay);
}

async function fetchOrderBundle(orderId) {
  const [oRes, iRes, eRes] = await Promise.all([
    sb.from("orders").select("*").eq("id", orderId).maybeSingle(),
    sb.from("order_items").select("*").eq("order_id", orderId),
    sb.from("order_events").select("*").eq("order_id", orderId),
  ]);
  const events = (eRes.data || []).sort(function (a, b) {
    return new Date(a.created_at) - new Date(b.created_at);
  });
  return { row: oRes.data || null, items: iRes.data || [], events: events };
}

async function onNewOrder(row) {
  if (!row || !row.id) return;
  if (DASH.orders.some(function (o) { return o.id === row.id; })) return;
  try {
    // بنجيب الطلب كامل من الداتابيز (مش من الـ payload) عشان الإجماليات
    // والبنود تكون مظبوطة دايمًا. لو السيرفر لسه بيكمّل الحساب، بنستنى
    // لحظة ونحاول تاني بدل ما نعرض صفر.
    let bundle = await fetchOrderBundle(row.id);
    const sum = bundle.items.reduce(function (s, i) {
      const unit = i.unit_price != null ? i.unit_price : i.price;
      return s + (Number(unit) || 0) * (Number(i.qty) || 0);
    }, 0);
    const subtotal = bundle.row ? Number(bundle.row.subtotal) || 0 : 0;
    if (!bundle.row || !bundle.items.length || Math.abs(sum - subtotal) > 0.5) {
      await new Promise(function (r) { setTimeout(r, 900); });
      bundle = await fetchOrderBundle(row.id);
    }
    const order = mapOrderRow(bundle.row || row, bundle.items, bundle.events);
    DASH.orders.unshift(order);
    DASH.unread += 1;
    renderOrders();
    renderOverview();
    Notify.dispatch("order.created", order);
  } catch (e) {
    console.warn("new order handling failed", e);
  }
}

function onOrderUpdated(row) {
  if (!row || !row.id) return;
  const order = DASH.orders.find(function (o) { return o.id === row.id; });
  if (!order) return;
  if (order.status !== row.status) {
    order.status = row.status;
    order.history = order.history || [];
    order.history.push({ status: row.status, at: Date.now(), note: "من جهاز تاني" });
    renderOrders();
    renderOverview();
  }
}

/* ============================================================
   التنقل والأحداث
   ============================================================ */
function setView(view) {
  DASH.view = view;
  qsa(".view").forEach(function (v) { v.classList.toggle("is-active", v.id === "view-" + view); });
  qsa(".side-nav button").forEach(function (b) {
    b.classList.toggle("is-active", b.getAttribute("data-view") === view);
  });
  const meta = VIEW_TITLES[view] || VIEW_TITLES.overview;
  document.getElementById("page-title").textContent = meta[0];
  document.getElementById("page-sub").textContent = meta[1];
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "orders") { DASH.unread = 0; renderOrders(); }
  if (view === "overview") renderOverview();
  if (view === "products") renderProductsTable();
  if (view === "settings") fillSettings();
}

/* عنوان الرجوع بعد لينك الدخول = نفس صفحة اللوحة الحالية */
function authRedirectUrl() {
  if (CFG.dashboardUrl) return CFG.dashboardUrl;
  return location.href.split("#")[0];
}

function wireAuthStatic() {
  const loginForm = document.getElementById("login-form");
  loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const errEl = document.getElementById("login-error");
    const btn = document.getElementById("login-btn");
    errEl.textContent = "";
    if (!validEmail(email)) { errEl.textContent = "اكتب إيميل صحيح"; return; }
    btn.disabled = true;
    btn.textContent = "بيتم الإرسال...";
    try {
      const { error } = await sb.auth.signInWithOtp({
        email: email,
        options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: false },
      });
      if (error) throw error;
      showAuthPanel("sent", { email: email });
    } catch (err) {
      const m = String(err.message || "").toLowerCase();
      if (m.indexOf("rate") !== -1 || m.indexOf("too many") !== -1) {
        errEl.textContent = "بعتنالك لينكات كتير — استنى دقيقة وجرّب تاني.";
      } else if (m.indexOf("signups not allowed") !== -1 || m.indexOf("not allowed") !== -1 || m.indexOf("user not found") !== -1) {
        errEl.textContent = "الإيميل ده مش مسجّل في المتجر — اطلب من صاحب المتجر يضيفه الأول.";
      } else {
        errEl.textContent = errText(err, "مش قادر أبعت اللينك");
      }
    } finally {
      btn.disabled = false;
      btn.textContent = "ابعتلي لينك الدخول";
    }
  });

  document.getElementById("resend-btn").addEventListener("click", async function () {
    const email = document.getElementById("sent-email").textContent;
    const note = document.getElementById("resend-note");
    note.textContent = "بيتم الإرسال...";
    const { error } = await sb.auth.signInWithOtp({
      email: email,
      options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: false },
    });
    note.textContent = error ? errText(error, "مش قادر أبعت تاني") : "اتبعت تاني — شوف إيميلك.";
  });

  document.getElementById("back-to-login").addEventListener("click", function () {
    showAuthPanel("login");
  });

  document.getElementById("denied-logout").addEventListener("click", async function () {
    await sb.auth.signOut();
    DASH.booted = false;
    showAuthPanel("login");
  });

  document.getElementById("offline-retry").addEventListener("click", function () {
    location.reload();
  });
}

function wireDashboard() {
  qsa(".side-nav button").forEach(function (b) {
    b.addEventListener("click", function () { setView(b.getAttribute("data-view")); });
  });

  document.addEventListener("click", function (e) {
    const jump = e.target.closest("[data-view-jump]");
    if (jump) { setView(jump.getAttribute("data-view-jump")); return; }

    const orderBtn = e.target.closest("[data-order]");
    if (orderBtn) { openOrder(orderBtn.getAttribute("data-order")); return; }

    const row = e.target.closest("[data-order-row]");
    if (row && !e.target.closest("select") && !e.target.closest("button")) {
      openOrder(row.getAttribute("data-order-row"));
      return;
    }

    const filterBtn = e.target.closest("[data-status]");
    if (filterBtn && filterBtn.classList.contains("chip")) {
      DASH.status = filterBtn.getAttribute("data-status");
      renderOrders();
      return;
    }

    const setStatus = e.target.closest("[data-set-status]");
    if (setStatus) {
      setOrderStatus(setStatus.getAttribute("data-set-status"), setStatus.getAttribute("data-status"));
      return;
    }

    const editBtn = e.target.closest("[data-edit-product]");
    if (editBtn) { openProductForm(editBtn.getAttribute("data-edit-product")); return; }

    const delBtn = e.target.closest("[data-del-product]");
    if (delBtn) { deleteProduct(delBtn.getAttribute("data-del-product")); return; }

    const closer = e.target.closest("[data-close]");
    if (closer) { closeModal(closer.getAttribute("data-close")); return; }

    if (e.target.classList.contains("modal")) closeModal(e.target.id);
  });

  document.addEventListener("change", function (e) {
    const sel = e.target.closest("[data-status-change]");
    if (sel) setOrderStatus(sel.getAttribute("data-status-change"), sel.value);
    const rf = e.target.closest("#restore-file");
    if (rf && rf.files && rf.files[0]) {
      importBackup(rf.files[0]);
      rf.value = "";
    }
  });

  document.getElementById("orders-search").addEventListener("input", function (e) {
    DASH.query = e.target.value;
    renderOrders();
  });

  document.getElementById("add-product-btn").addEventListener("click", function () { openProductForm(null); });
  document.getElementById("export-btn").addEventListener("click", exportCsv);
  document.getElementById("backup-btn").addEventListener("click", exportBackup);
  document.getElementById("backup-json-btn").addEventListener("click", exportBackup);
  document.getElementById("refresh-btn").addEventListener("click", function () { refreshData(false); });

  document.getElementById("mute-btn").addEventListener("click", function () {
    Notify.setMuted(!Notify.muted);
    toast(Notify.muted ? "صوت التنبيه اتقفل" : "صوت التنبيه اتشغّل");
    if (!Notify.muted) Notify.sound();
  });

  document.getElementById("live-pill").addEventListener("click", function () {
    if (!DASH.live) { DASH.retryDelay = 3000; subscribeOrders(); }
  });

  document.getElementById("settings-form").addEventListener("submit", function (e) {
    e.preventDefault();
    saveSettings(e.target);
  });

  document.getElementById("logout-btn").addEventListener("click", async function () {
    await sb.auth.signOut();
    DASH.booted = false;
    if (DASH.channel) { try { sb.removeChannel(DASH.channel); } catch (err) {} DASH.channel = null; }
    showAuthPanel("login");
  });

  document.getElementById("reset-btn").addEventListener("click", function () {
    if (!confirm("هيمسح الكاش المحلي بس (البيانات في السحابة مش هتتأثر). نكمل؟")) return;
    try {
      localStorage.removeItem(KEYS.products);
      localStorage.removeItem(KEYS.settings);
      localStorage.removeItem(KEYS.orders);
    } catch (e) {}
    toast("تم مسح الكاش المحلي");
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") qsa(".modal.is-open").forEach(function (m) { closeModal(m.id); });
  });

  // إعادة الاتصال بعد ما التاب يرجع للمقدمة أو النت يرجع
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && DASH.booted) {
      if (!DASH.live) { DASH.retryDelay = 3000; subscribeOrders(); }
      refreshData(true);
    }
  });
  window.addEventListener("online", function () {
    if (DASH.booted && !DASH.live) { DASH.retryDelay = 3000; subscribeOrders(); }
  });
}

/* ---------------- التحقق من صلاحية الأدمن ---------------- */
async function checkAdmin() {
  // المصدر الأساسي: دالة is_store_admin() في الداتابيز
  try {
    const rpc = await sb.rpc("is_store_admin");
    if (!rpc.error && typeof rpc.data === "boolean") return rpc.data;
  } catch (e) {}

  // احتياطي: محاولة كتابة غير مؤثرة على الإعدادات (الـ RLS بتسمح بيها للأدمن بس)
  if (DASH.settings && DASH.settings.currency) {
    const probe = await sb.from("store_settings")
      .update({ currency: DASH.settings.currency })
      .eq("id", 1)
      .select("id");
    if (!probe.error && Array.isArray(probe.data) && probe.data.length) return true;
  }
  const adm = await sb.from("store_admins").select("email").eq("email", DASH.user.email).limit(1);
  if (!adm.error && Array.isArray(adm.data) && adm.data.length) return true;
  return false;
}

/* ---------------- بدء الجلسة ---------------- */
async function startSession(session) {
  if (DASH.booted) return;
  DASH.user = session.user;
  try { await loadSettings(); } catch (e) {}

  const admin = await checkAdmin();
  if (!admin) {
    showAuthPanel("denied", { email: DASH.user.email });
    return;
  }

  DASH.isAdmin = true;
  DASH.booted = true;
  hideAuthScreen();
  try {
    await loadAll();
  } catch (e) {
    toast(errText(e, "مش قادر أجيب البيانات"), "bad");
  }
  renderAll();
  if (!DASH.wired) { wireDashboard(); DASH.wired = true; }
  setView("overview");
  subscribeOrders();
}

async function boot() {
  bindStore();
  Notify.init();
  sb = supabaseClient();

  if (!sb) {
    showAuthPanel("offline");
    document.getElementById("login-form").addEventListener("submit", function (e) { e.preventDefault(); });
    document.getElementById("offline-retry").addEventListener("click", function () { location.reload(); });
    return;
  }

  wireAuthStatic();

  const res = await sb.auth.getSession();
  if (res && res.data && res.data.session) {
    await startSession(res.data.session);
  } else {
    showAuthPanel("login");
  }

  sb.auth.onAuthStateChange(function (event, session) {
    if (event === "SIGNED_IN" && session) startSession(session);
    if (event === "SIGNED_OUT") {
      DASH.booted = false;
      showAuthPanel("login");
    }
  });
}

document.addEventListener("DOMContentLoaded", boot);
