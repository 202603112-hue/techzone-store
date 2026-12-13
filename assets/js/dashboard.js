/* ============================================================
   dashboard.js  —  لوحة تحكم صاحب المتجر
   ============================================================ */

const dashState = {
  view: "overview",
  status: "all",
  query: "",
};

const VIEW_TITLES = {
  overview: ["نظرة عامة", "ملخص أداء المتجر والطلبات الجديدة"],
  orders: ["الطلبات", "كل الطلبات الواردة — غيّر الحالة وافتح التفاصيل"],
  products: ["المنتجات", "الأسعار والمخزون — أي تعديل بيظهر في المتجر فورًا"],
  settings: ["إعدادات المتجر", "بيانات المتجر، الشحن، والنسخ الاحتياطي"],
};

/* ---------------- قفل اللوحة ---------------- */
const UNLOCK_KEY = "tz.unlocked";
function isUnlocked() {
  try { return sessionStorage.getItem(UNLOCK_KEY) === "1"; } catch (e) { return false; }
}
function setUnlocked(on) {
  try {
    if (on) sessionStorage.setItem(UNLOCK_KEY, "1");
    else sessionStorage.removeItem(UNLOCK_KEY);
  } catch (e) {}
}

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
  return order.items.reduce((s, i) => s + i.qty, 0);
}

function bindStore() {
  const s = DB.settings();
  qsa("[data-bind='storeName']").forEach((el) => (el.textContent = s.storeName));
  document.title = "لوحة تحكم " + s.storeName;
}

/* ---------------- التنقل ---------------- */
function setView(view) {
  dashState.view = view;
  qsa(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + view));
  qsa(".side-nav button").forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-view") === view));
  const meta = VIEW_TITLES[view] || VIEW_TITLES.overview;
  document.getElementById("page-title").textContent = meta[0];
  document.getElementById("page-sub").textContent = meta[1];
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "overview") renderOverview();
  if (view === "orders") renderOrders();
  if (view === "products") renderProductsTable();
  if (view === "settings") fillSettings();
}

/* ---------------- نظرة عامة ---------------- */
function renderOverview() {
  const orders = DB.orders();
  const products = DB.products();
  const active = orders.filter((o) => o.status !== "cancelled");
  const revenue = active.reduce((s, o) => s + o.total, 0);
  const newCount = orders.filter((o) => o.status === "new").length;
  const avg = active.length ? revenue / active.length : 0;
  const lowStock = products.filter((p) => Number(p.stock) <= 5).length;

  document.getElementById("kpis").innerHTML =
    kpi("إجمالي الطلبات", orders.length, "طلب", "chart", "info") +
    kpi("إجمالي المبيعات", money(revenue), "بدون الطلبات الملغية", "card", "") +
    kpi("طلبات جديدة", newCount, "محتاجة تأكيد", "box", "warn") +
    kpi("متوسط قيمة الطلب", money(avg), "محسوب على " + active.length + " طلب", "chart", "ok");

  // الرسم البياني
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const start = today.getTime() - i * 86400000;
    const end = start + 86400000;
    const count = orders.filter((o) => o.createdAt >= start && o.createdAt < end).length;
    days.push({ start: start, count: count });
  }
  const max = Math.max.apply(null, days.map((d) => d.count).concat([1]));
  document.getElementById("chart").innerHTML =
    '<div class="chart__bars">' +
    days
      .map((d) => {
        const h = Math.max(6, Math.round((d.count / max) * 100));
        const label = AR_DAYS[new Date(d.start).getDay()];
        return (
          '<div class="chart__col">' +
            '<div class="chart__bar" style="height:' + h + '%" title="' + d.count + ' طلب">' +
              "<span>" + d.count + "</span></div>" +
            '<span class="chart__label">' + label + "</span>" +
          "</div>"
        );
      })
      .join("") +
    "</div>";
  document.getElementById("chart-total").textContent =
    days.reduce((s, d) => s + d.count, 0) + " طلب في آخر 7 أيام";

  // أحدث الطلبات
  const recent = orders.slice(0, 5);
  document.getElementById("recent-orders").innerHTML = recent.length
    ? recent
        .map(
          (o) =>
            '<div class="mini-line" style="padding:12px 20px;cursor:pointer" data-order="' + o.id + '">' +
              '<div class="mini-line__img" style="background:linear-gradient(135deg,#7c3aed,#0e7490)">' +
                icon("box", 18) + "</div>" +
              '<div class="mini-line__name">' + escapeHtml(o.customer.name) +
                '<div class="mini-line__qty">' + escapeHtml(o.number) + " · " + timeAgo(o.createdAt) + "</div></div>" +
              '<div style="text-align:end"><strong style="display:block;font-size:13px">' + money(o.total) + "</strong>" +
                statusBadge(o.status) + "</div>" +
            "</div>"
        )
        .join("")
    : '<div style="padding:34px;text-align:center;color:var(--muted)">مفيش طلبات لسه</div>';

  renderTopProducts(products);
  renderLowStock(products);

  document.getElementById("nav-orders-count").textContent = newCount;
}

function renderTopProducts(products) {
  const host = document.getElementById("top-products");
  if (!host) return;
  const top = products.slice().sort((a, b) => (b.sold || 0) - (a.sold || 0)).slice(0, 5);
  const max = Math.max.apply(null, top.map((p) => p.sold || 0).concat([1]));
  host.innerHTML = top.length
    ? top
        .map((p) => {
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
        })
        .join("")
    : '<div style="padding:30px;text-align:center;color:var(--muted)">مفيش بيانات</div>';
}

function renderLowStock(products) {
  const host = document.getElementById("low-stock");
  if (!host) return;
  const low = products.filter((p) => Number(p.stock) <= 5).sort((a, b) => a.stock - b.stock);
  host.innerHTML = low.length
    ? low
        .slice(0, 6)
        .map(
          (p) =>
            '<div class="mini-line" style="padding:11px 20px">' +
              '<div class="mini-line__name">' + escapeHtml(p.name) +
                '<div class="mini-line__qty">' + escapeHtml(categoryLabel(p.category)) + "</div></div>" +
              '<span class="pill ' + (Number(p.stock) === 0 ? "pill--bad" : "pill--warn") + '">' +
                (Number(p.stock) === 0 ? "نفد" : p.stock + " قطعة") + "</span>" +
              '<button class="btn btn--ghost btn--sm" data-edit-product="' + p.id + '">تعديل</button>' +
            "</div>"
        )
        .join("")
    : '<div style="padding:30px;text-align:center;color:var(--muted)">كل المنتجات مخزونها كويس</div>';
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

/* ---------------- الطلبات ---------------- */
function filteredOrders() {
  let list = DB.orders();
  if (dashState.status !== "all") list = list.filter((o) => o.status === dashState.status);
  const q = dashState.query.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (o) =>
        String(o.number).toLowerCase().indexOf(q) !== -1 ||
        o.customer.name.toLowerCase().indexOf(q) !== -1 ||
        String(o.customer.phone).indexOf(q) !== -1 ||
        (o.customer.gov || "").toLowerCase().indexOf(q) !== -1
    );
  }
  return list;
}

function renderOrders() {
  const all = DB.orders();
  const counts = { all: all.length };
  STATUS_ORDER.forEach((s) => (counts[s] = all.filter((o) => o.status === s).length));

  document.getElementById("status-filters").innerHTML =
    '<button class="chip' + (dashState.status === "all" ? " is-active" : "") + '" data-status="all">الكل (' + counts.all + ")</button>" +
    STATUS_ORDER.map(
      (s) =>
        '<button class="chip' + (dashState.status === s ? " is-active" : "") + '" data-status="' + s + '">' +
        STATUSES[s].label + " (" + (counts[s] || 0) + ")</button>"
    ).join("");

  const list = filteredOrders();
  const body = document.getElementById("orders-body");
  body.innerHTML = list.length
    ? list
        .map(
          (o) =>
            '<tr data-order-row="' + o.id + '">' +
              '<td><span class="cell-strong">' + escapeHtml(o.number) + "</span>" +
                '<div class="cell-sub">' + escapeHtml(PAYMENTS[o.payment] || "") + "</div></td>" +
              "<td>" + escapeHtml(o.customer.name) +
                '<div class="cell-sub" dir="ltr" style="text-align:start">' + escapeHtml(o.customer.phone) + "</div></td>" +
              "<td>" + escapeHtml(o.customer.gov || "—") + "</td>" +
              '<td><span class="cell-strong">' + orderItemsCount(o) + "</span> قطعة" +
                '<div class="cell-sub">' + escapeHtml(o.items[0] ? o.items[0].name.slice(0, 26) : "") +
                (o.items.length > 1 ? " +" + (o.items.length - 1) : "") + "</div></td>" +
              '<td><span class="cell-strong">' + money(o.total) + "</span></td>" +
              "<td>" + fmtDate(o.createdAt) + '<div class="cell-sub">' + fmtTime(o.createdAt) + "</div></td>" +
              '<td><select class="status-select" data-status-change="' + o.id + '" ' +
                'style="color:' + STATUSES[o.status].color + ";border-color:" + STATUSES[o.status].color + '22;background:' + STATUSES[o.status].bg + '">' +
                STATUS_ORDER.map(
                  (s) => '<option value="' + s + '"' + (s === o.status ? " selected" : "") + ">" + STATUSES[s].label + "</option>"
                ).join("") +
              "</select></td>" +
              '<td><div class="row-actions"><button class="btn btn--ghost btn--sm" data-order="' + o.id + '">تفاصيل</button></div></td>' +
            "</tr>"
        )
        .join("")
    : '<tr><td colspan="8" style="padding:44px;text-align:center;color:var(--muted)">مفيش طلبات مطابقة للفلتر ده</td></tr>';

  document.getElementById("nav-orders-count").textContent = counts.new || 0;
}

function openOrder(id) {
  const order = DB.orders().find((o) => o.id === id);
  if (!order) return;
  const products = DB.products();
  const timeline = (order.history || []).slice().reverse();

  document.getElementById("order-modal-content").innerHTML =
    '<div class="order-detail">' +
      '<div class="od__head">' +
        "<div><h3>طلب " + escapeHtml(order.number) + "</h3>" +
          '<div class="cell-sub">' + fmtDateTime(order.createdAt) + " · " + escapeHtml(PAYMENTS[order.payment] || "") + "</div></div>" +
        "<div>" + statusBadge(order.status) + "</div>" +
      "</div>" +
      '<div class="od__body">' +
        '<div class="od__section">' +
          "<h4>" + icon("pin", 15) + " بيانات العميل</h4>" +
          '<div class="info-grid">' +
            '<div class="info-item"><small>الاسم</small><strong>' + escapeHtml(order.customer.name) + "</strong></div>" +
            '<div class="info-item"><small>الموبايل</small><strong dir="ltr" style="display:block;text-align:end">' + escapeHtml(order.customer.phone) + "</strong></div>" +
            '<div class="info-item"><small>المحافظة</small><strong>' + escapeHtml(order.customer.gov || "—") + "</strong></div>" +
            '<div class="info-item"><small>طريقة الدفع</small><strong>' + escapeHtml(PAYMENTS[order.payment] || "—") + "</strong></div>" +
            '<div class="info-item" style="grid-column:1/-1"><small>العنوان</small><strong>' + escapeHtml(order.customer.address) + "</strong></div>" +
            (order.customer.notes
              ? '<div class="info-item" style="grid-column:1/-1"><small>ملاحظات</small><strong>' + escapeHtml(order.customer.notes) + "</strong></div>"
              : "") +
          "</div>" +
        "</div>" +

        '<div class="od__section">' +
          "<h4>" + icon("box", 15) + " المنتجات (" + orderItemsCount(order) + " قطعة)</h4>" +
          order.items
            .map((item) => {
              const p = products.find((x) => x.id === item.productId) || {};
              const c = p.colors || ["#7c3aed", "#0e7490"];
              return (
                '<div class="od-item">' +
                  '<div class="od-item__img" style="background:' + gradientOf(p) + '">' +
                    mediaInner(p, 20) + "</div>" +
                  "<div>" + escapeHtml(item.name) + '<div class="cell-sub"><bdi dir="ltr">' +
                    item.qty + " × " + moneyPlain(item.price) + "</bdi> " + DB.settings().currency + "</div></div>" +
                  "<strong>" + money(item.qty * item.price) + "</strong>" +
                "</div>"
              );
            })
            .join("") +
        "</div>" +

        '<div class="od__section">' +
          '<div class="od__totals">' +
            '<div class="sum-row"><span>الإجمالي الفرعي</span><span>' + money(order.subtotal) + "</span></div>" +
            '<div class="sum-row"><span>الشحن</span><span>' + (order.shipping === 0 ? '<span class="free-tag">مجاني</span>' : money(order.shipping)) + "</span></div>" +
            '<div class="sum-row sum-row--total"><span>الإجمالي</span><span>' + money(order.total) + "</span></div>" +
          "</div>" +
        "</div>" +

        '<div class="od__section">' +
          "<h4>" + icon("clock", 15) + " حالة الطلب</h4>" +
          '<div class="status-actions" style="margin-bottom:16px">' +
            STATUS_ORDER.map(
              (s) =>
                '<button data-set-status="' + order.id + '" data-status="' + s + '"' +
                (s === order.status ? ' class="is-current"' : "") + ">" + STATUSES[s].label + "</button>"
            ).join("") +
          "</div>" +
          '<div class="timeline">' +
            timeline
              .map(
                (h) =>
                  '<div class="timeline__row"><span class="timeline__dot is-on"></span>' +
                  '<div class="timeline__text"><strong>' + STATUSES[h.status].label + "</strong>" +
                  "<small>" + fmtDateTime(h.at) + "</small></div></div>"
              )
              .join("") +
          "</div>" +
        "</div>" +
      "</div>" +
    "</div>";

  openModal("order-modal");
}

function setOrderStatus(orderId, status) {
  const orders = DB.orders();
  const order = orders.find((o) => o.id === orderId);
  if (!order || order.status === status) return;
  order.status = status;
  order.history = order.history || [];
  order.history.push({ status: status, at: Date.now() });
  DB.saveOrders(orders);
  renderOrders();
  renderOverview();
  if (document.getElementById("order-modal").classList.contains("is-open")) openOrder(orderId);
  toast("تم تحديث حالة الطلب إلى «" + STATUSES[status].label + "»");
}

/* ---------------- المنتجات ---------------- */
function renderProductsTable() {
  const products = DB.products();
  const low = products.filter((p) => Number(p.stock) <= 5).length;
  document.getElementById("products-sub").textContent =
    products.length + " منتج · " + low + " منتج مخزونه قليل";

  document.getElementById("products-body").innerHTML = products
    .map((p) => {
      const c = p.colors || ["#7c3aed", "#0e7490"];
      return (
        '<tr>' +
          '<td><div style="display:flex;align-items:center;gap:10px">' +
            '<span class="thumb" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#fff;background:' + gradientOf(p) + '">' +
              mediaInner(p, 18) + "</span>" +
            "<div><span class=\"cell-strong\">" + escapeHtml(p.name) + "</span>" +
              '<div class="cell-sub">' + escapeHtml((p.desc || "").slice(0, 42)) + "...</div></div>" +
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
    })
    .join("");
}

function categoryLabel(id) {
  const c = STORE_DATA.categories.find((x) => x.id === id);
  return c ? c.name : id;
}

function openProductForm(productId) {
  const products = DB.products();
  const p = productId ? products.find((x) => x.id === productId) : null;
  const isEdit = !!p;
  const data = p || {
    name: "", category: "audio", price: "", oldPrice: "", stock: 10,
    icon: "box", desc: "", features: [], colors: ["#7c3aed", "#0e7490"], rating: 4.5, sold: 0,
    image: "",
  };
  let pendingImage = data.image || "";

  document.getElementById("product-form-content").innerHTML =
    '<div style="padding:28px 28px 26px">' +
      "<h3 style=\"font-size:19px\">" + (isEdit ? "تعديل منتج" : "إضافة منتج جديد") + "</h3>" +
      '<p class="hint" style="color:var(--muted);font-size:13px;margin-top:4px">التعديل بيظهر في المتجر بعد الحفظ مباشرة.</p>' +
      '<form id="product-form" style="margin-top:18px">' +
        '<div class="form-grid">' +
          '<div class="field field--full"><label>اسم المنتج</label><input name="name" value="' + escapeHtml(data.name) + '" required></div>' +
          '<div class="field"><label>القسم</label><select name="category">' +
            STORE_DATA.categories.filter((c) => c.id !== "all").map(
              (c) => '<option value="' + c.id + '"' + (c.id === data.category ? " selected" : "") + ">" + c.name + "</option>"
            ).join("") +
          "</select></div>" +
          '<div class="field"><label>الأيقونة</label><select name="icon">' +
            ["headphones","earbuds","watch","keyboard","mouse","speaker","powerbank","charger","hub","stand","ssd","webcam","controller","ringlight","bulb","box"].map(
              (i) => '<option value="' + i + '"' + (i === data.icon ? " selected" : "") + ">" + i + "</option>"
            ).join("") +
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
                mediaInner(Object.assign({}, data, { image: pendingImage }), 40) +
              "</div>" +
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
                '<p class="img-pick__hint" id="img-hint">' + (pendingImage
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

  /* ---- اختيار صورة المنتج ---- */
  const previewEl = document.getElementById("img-preview");
  const hintEl = document.getElementById("img-hint");
  const urlInput = document.getElementById("img-url");

  function refreshPreview() {
    previewEl.innerHTML = mediaInner(Object.assign({}, data, { image: pendingImage }), 40);
  }

  document.getElementById("img-file").addEventListener("change", function () {
    const file = this.files && this.files[0];
    if (!file) return;
    if (file.type.indexOf("image/") !== 0) {
      toast("الملف لازم يكون صورة (JPG أو PNG)", "bad");
      return;
    }
    hintEl.textContent = "بيتم تجهيز الصورة...";
    downscaleImage(file, 900, 0.82)
      .then(function (out) {
        pendingImage = out.dataUrl;
        refreshPreview();
        hintEl.textContent =
          "تم تجهيز الصورة: " + out.width + "×" + out.height +
          " — حوالي " + Math.max(1, Math.round(out.bytes / 1024)) + " كيلوبايت";
        urlInput.value = "";
      })
      .catch(function () {
        hintEl.textContent = "مش قادر أقرأ الصورة دي — جرّب صورة تانية.";
        toast("مش قادر أقرأ الصورة دي", "bad");
      });
  });

  document.getElementById("img-url-apply").addEventListener("click", function () {
    const v = urlInput.value.trim();
    if (!v) {
      toast("الصق لينك الصورة الأول", "bad");
      return;
    }
    pendingImage = v;
    refreshPreview();
    hintEl.textContent = "بيستخدم صورة من لينك خارجي — لازم اللينك يفضل شغال عشان الصورة تظهر.";
  });

  document.getElementById("img-remove").addEventListener("click", function () {
    pendingImage = "";
    urlInput.value = "";
    document.getElementById("img-file").value = "";
    refreshPreview();
    hintEl.textContent = "اتشالت الصورة — المنتج هيرجع للأيقونة واللون.";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const list = DB.products();
    const values = {
      name: form.name.value.trim(),
      category: form.category.value,
      icon: form.icon.value,
      price: Number(form.price.value) || 0,
      oldPrice: Number(form.oldPrice.value) || 0,
      stock: Number(form.stock.value) || 0,
      sold: Number(form.sold.value) || 0,
      desc: form.desc.value.trim(),
      features: form.features.value.split("\n").map((s) => s.trim()).filter(Boolean),
      colors: [form.colorA.value, form.colorB.value],
      image: pendingImage,
    };
    if (!values.name || values.price <= 0) {
      toast("اكتب اسم المنتج وسعر أكبر من صفر", "bad");
      return;
    }
    if (isEdit) {
      const idx = list.findIndex((x) => x.id === productId);
      list[idx] = Object.assign({}, list[idx], values);
      toast("تم حفظ تعديلات المنتج");
    } else {
      values.id = "p_" + Date.now();
      values.rating = 4.5;
      list.push(values);
      toast("تمت إضافة المنتج للمتجر");
    }
    const saved = DB.saveProducts(list);
    if (!saved.ok) {
      toast(
        "مساحة التخزين في المتصفح امتلت — الصورة كبيرة. جرّب صورة أصغر أو احذف صورة منتج تاني.",
        "bad"
      );
      return;
    }
    renderProductsTable();
    closeModal("product-form-modal");
  });

  openModal("product-form-modal");
}

function deleteProduct(productId) {
  const p = DB.products().find((x) => x.id === productId);
  if (!p) return;
  if (!confirm("هتحذف «" + p.name + "» من المتجر. متأكد؟")) return;
  DB.saveProducts(DB.products().filter((x) => x.id !== productId));
  renderProductsTable();
  toast("تم حذف المنتج");
}

/* ---------------- الإعدادات ---------------- */
function fillSettings() {
  const s = DB.settings();
  const form = document.getElementById("settings-form");
  ["storeName", "tagline", "currency", "phone", "email", "hours", "shipping", "freeShippingOver", "address", "adminCode"].forEach((k) => {
    if (form[k]) form[k].value = s[k] == null ? "" : s[k];
  });
}

/* ---------------- تحقق من بيانات الإعدادات ---------------- */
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

/* ---------------- نسخة احتياطية JSON ---------------- */
function exportBackup() {
  const payload = {
    app: "techzone-store",
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: DB.settings(),
    products: DB.products(),
    orders: DB.orders(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  a.href = url;
  a.download =
    "techzone-backup-" + d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0") + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast("تم تنزيل نسخة JSON فيها " + payload.products.length + " منتج و" + payload.orders.length + " طلب");
}

function importBackup(file) {
  const reader = new FileReader();
  reader.onerror = function () { toast("مش قادر أقرأ الملف ده", "bad"); };
  reader.onload = function () {
    let data;
    try {
      data = JSON.parse(reader.result);
    } catch (e) {
      toast("الملف مش JSON صالح", "bad");
      return;
    }
    const hasProducts = data && Array.isArray(data.products);
    const hasSettings = data && data.settings && typeof data.settings === "object";
    if (!hasProducts && !hasSettings) {
      toast("الملف ده مش نسخة احتياطية من المتجر", "bad");
      return;
    }
    if (!confirm("الاسترجاع هيستبدل المنتجات والإعدادات الحالية باللي في الملف. متأكد؟")) return;

    if (hasSettings) DB.saveSettings(data.settings);
    if (hasProducts) {
      const res = DB.saveProducts(data.products);
      if (!res.ok) {
        toast("مساحة التخزين مش كفاية للنسخة دي — جرّب نسخة فيها صور أقل", "bad");
        return;
      }
    }
    if (Array.isArray(data.orders)) DB.saveOrders(data.orders);

    bindStore();
    renderOverview();
    renderOrders();
    renderProductsTable();
    fillSettings();
    toast("تم الاسترجاع: " + (hasProducts ? data.products.length + " منتج" : "الإعدادات"));
  };
  reader.readAsText(file);
}

/* ---------------- تصدير CSV ---------------- */
function exportCsv() {
  const orders = DB.orders();
  const rows = [
    ["رقم الطلب", "التاريخ", "الاسم", "الموبايل", "المحافظة", "العنوان", "المنتجات", "الإجمالي", "الدفع", "الحالة"],
  ];
  orders.forEach((o) => {
    rows.push([
      o.number,
      fmtDateTime(o.createdAt),
      o.customer.name,
      o.customer.phone,
      o.customer.gov,
      o.customer.address,
      o.items.map((i) => i.name + " ×" + i.qty).join(" | "),
      o.total,
      PAYMENTS[o.payment] || o.payment,
      STATUSES[o.status] ? STATUSES[o.status].label : o.status,
    ]);
  });
  const csv = "\uFEFF" + rows
    .map((r) => r.map((cell) => '"' + String(cell == null ? "" : cell).replace(/"/g, '""') + '"').join(","))
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  a.href = url;
  a.download = "orders-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast("تم تصدير " + orders.length + " طلب لملف CSV");
}

/* ---------------- الأحداث ---------------- */
function wireDashboard() {
  qsa(".side-nav button").forEach((b) => {
    b.addEventListener("click", () => setView(b.getAttribute("data-view")));
  });

  document.addEventListener("click", (e) => {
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
      dashState.status = filterBtn.getAttribute("data-status");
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

  document.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-status-change]");
    if (sel) setOrderStatus(sel.getAttribute("data-status-change"), sel.value);
  });

  document.getElementById("orders-search").addEventListener("input", (e) => {
    dashState.query = e.target.value;
    renderOrders();
  });

  document.getElementById("add-product-btn").addEventListener("click", () => openProductForm(null));
  document.getElementById("export-btn").addEventListener("click", exportCsv);
  document.getElementById("backup-btn").addEventListener("click", exportBackup);
  document.getElementById("backup-json-btn").addEventListener("click", exportBackup);
  document.getElementById("restore-file").addEventListener("change", function () {
    const file = this.files && this.files[0];
    if (file) importBackup(file);
    this.value = "";
  });
  document.getElementById("lock-btn").addEventListener("click", function () {
    setUnlocked(false);
    location.reload();
  });

  document.getElementById("settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;

    const phone = validStorePhone(form.phone.value);
    const email = validEmail(form.email.value);
    const adminCode = form.adminCode.value.trim();
    let ok = true;

    settingsFieldError("phone", !phone);
    if (!phone) ok = false;
    settingsFieldError("email", !email);
    if (!email) ok = false;
    settingsFieldError("adminCode", adminCode.length < 4);
    if (adminCode.length < 4) ok = false;

    if (!ok) {
      const firstBad = form.querySelector(".field.has-error input");
      if (firstBad) firstBad.focus();
      toast("راجع الحقول المعلّمة بالأحمر قبل الحفظ", "bad");
      return;
    }

    DB.saveSettings({
      storeName: form.storeName.value.trim() || STORE_DATA.settings.storeName,
      tagline: form.tagline.value.trim(),
      currency: form.currency.value.trim() || "ج.م",
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      hours: form.hours.value.trim(),
      shipping: Number(form.shipping.value) || 0,
      freeShippingOver: Number(form.freeShippingOver.value) || 0,
      address: form.address.value.trim(),
      adminCode: adminCode,
    });
    bindStore();
    toast("تم حفظ إعدادات المتجر");
  });

  document.getElementById("reset-btn").addEventListener("click", () => {
    if (!confirm("هيتم مسح كل الطلبات والتعديلات وترجع البيانات التجريبية الأصلية. متأكد؟")) return;
    DB.resetAll();
    renderOverview();
    renderOrders();
    renderProductsTable();
    fillSettings();
    bindStore();
    toast("تمت إعادة تعيين البيانات");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") qsa(".modal.is-open").forEach((m) => closeModal(m.id));
  });
}

/* ---------------- التشغيل ---------------- */
document.addEventListener("DOMContentLoaded", () => {
  DB.products();
  DB.orders();
  bindStore();

  const lockEl = document.getElementById("lock-screen");
  const app = document.getElementById("dash-app");
  const codeInput = document.getElementById("lock-code");
  const errEl = document.getElementById("lock-error");
  let started = false;

  function openDashboard() {
    if (started) return;
    started = true;
    lockEl.style.display = "none";
    app.hidden = false;
    renderOverview();
    renderOrders();
    renderProductsTable();
    fillSettings();
    wireDashboard();
    setView("overview");
  }

  if (isUnlocked()) {
    openDashboard();
    return;
  }

  app.hidden = true;
  lockEl.style.display = "grid";
  setTimeout(function () { codeInput.focus(); }, 50);

  document.getElementById("lock-form").addEventListener("submit", function (e) {
    e.preventDefault();
    const entered = codeInput.value.trim();
    const real = String(DB.settings().adminCode || "1234");
    if (entered === real) {
      setUnlocked(true);
      errEl.textContent = "";
      openDashboard();
    } else {
      errEl.textContent = "الكود غلط — جرّب تاني";
      codeInput.value = "";
      codeInput.focus();
      const card = document.querySelector(".lock__card");
      card.classList.remove("is-shake");
      void card.offsetWidth;
      card.classList.add("is-shake");
    }
  });
});
