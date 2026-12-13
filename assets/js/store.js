/* ============================================================
   store.js  —  تشغيل واجهة المتجر
   ============================================================ */

const state = {
  category: "all",
  query: "",
  sort: "featured",
};

/* ---------------- تحميل بيانات المتجر من الباك إند ---------------- */
/* لو الشبكة وقعت أو المشروع مش متاح، الصفحة بتكمل بالبيانات المحلية
   من data.js من غير أي رسالة مرعبة للعميل. */
async function loadStore() {
  const client = supabaseClient();
  if (!client) return false;
  try {
    const [catsRes, prodsRes, setRes] = await Promise.all([
      client.from("categories").select("*").order("sort_order", { ascending: true }),
      client.from("products").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
      client.from("store_settings").select("*").eq("id", 1).maybeSingle(),
    ]);
    if (prodsRes.error) throw prodsRes.error;
    if (!Array.isArray(prodsRes.data) || !prodsRes.data.length) return false;

    LIVE.products = prodsRes.data.map(mapProductRow);
    LIVE.categories = (catsRes.data || []).map(function (c) {
      return { id: c.id, name: c.name };
    });
    LIVE.settings = mapSettingsRow(setRes.data);
    LIVE.online = true;
    return true;
  } catch (e) {
    LIVE.online = false;
    return false;
  }
}

function refreshStorefront() {
  bindSettings();
  renderCategories();
  renderProducts();
  renderCart();
  renderCartBadge();
}

/* رسالة عربية مفهومة لأخطاء إنشاء الطلب */
function friendlyOrderError(raw) {
  const msg = String(raw || "");
  if (!msg) return "مش عارفين نكمّل الطلب دلوقتي — جرّب تاني بعد شوية.";
  if (msg.indexOf("السلة فاضية") !== -1) return "السلة فاضية — اختار منتج الأول.";
  if (msg.indexOf("اسم العميل") !== -1) return "اكتب الاسم بالكامل.";
  if (msg.indexOf("رقم الموبايل") !== -1) return "رقم الموبايل مش صحيح — اكتب رقم مصري من 11 رقم.";
  if (msg.indexOf("منتج غير معروف") !== -1) return "في منتج في سلتك مبقى متاح — حدّث السلة وجرّب تاني.";
  if (msg.indexOf("مخزون") !== -1 || msg.indexOf("متاح") !== -1) return "الكمية المطلوبة مش متاحة حاليًا — عدّل السلة وجرّب تاني.";
  if (msg.toLowerCase().indexOf("failed to fetch") !== -1 || msg.toLowerCase().indexOf("network") !== -1) {
    return "النت فصل عندنا — جرّب تاني بعد لحظة.";
  }
  return msg;
}

/* ---------------- أدوات النوافذ ---------------- */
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
  if (!document.querySelector(".modal.is-open") && !document.querySelector(".drawer.is-open")) {
    document.body.style.overflow = "";
  }
}
function openCart() {
  document.getElementById("cart-drawer").classList.add("is-open");
  document.getElementById("cart-drawer").setAttribute("aria-hidden", "false");
  document.getElementById("overlay").classList.add("is-open");
  document.body.style.overflow = "hidden";
  renderCart();
}
function closeCart() {
  document.getElementById("cart-drawer").classList.remove("is-open");
  document.getElementById("cart-drawer").setAttribute("aria-hidden", "true");
  document.getElementById("overlay").classList.remove("is-open");
  if (!document.querySelector(".modal.is-open")) document.body.style.overflow = "";
}

/* ---------------- بيانات المتجر ---------------- */
function bindSettings() {
  const s = DB.settings();
  qsa("[data-bind='storeName']").forEach((el) => (el.textContent = s.storeName));
  qsa("[data-bind='tagline']").forEach((el) => (el.textContent = s.tagline));
  document.title = s.storeName + " | إلكترونيات أصلية";
  const offer = document.getElementById("topbar-offer");
  if (offer) {
    offer.innerHTML =
      icon("truck", 15) +
      "<span>" +
      (s.freeShippingOver > 0
        ? "شحن مجاني للطلبات فوق " + moneyPlain(s.freeShippingOver) + " " + s.currency
        : "شحن لكل المحافظات") +
      " — توصيل لكل محافظات مصر</span>";
  }
  const phoneEls = [document.getElementById("topbar-phone"), document.getElementById("footer-phone")];
  phoneEls.forEach((el) => { if (el) el.textContent = s.phone; });
  const email = document.getElementById("footer-email");
  if (email) email.textContent = s.email;
  const addr = document.getElementById("footer-address");
  if (addr) addr.textContent = s.address;
  const hours = document.getElementById("footer-hours");
  if (hours) hours.textContent = s.hours;
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
}

/* ---------------- الأقسام ---------------- */
function renderCategories() {
  const host = document.getElementById("category-chips");
  const products = DB.products();
  host.innerHTML = categoriesList()
    .map((c) => {
      const count =
        c.id === "all" ? products.length : products.filter((p) => p.category === c.id).length;
      if (count === 0 && c.id !== "all") return "";
      return (
        '<button class="chip' + (state.category === c.id ? " is-active" : "") +
        '" data-cat="' + c.id + '">' + escapeHtml(c.name) +
        ' <span style="opacity:.55">(' + count + ")</span></button>"
      );
    })
    .join("");
}

/* ---------------- المنتجات ---------------- */
function visibleProducts() {
  const products = DB.products();
  const q = state.query.trim().toLowerCase();
  let list = products.filter((p) => {
    const inCat = state.category === "all" || p.category === state.category;
    const inQuery =
      !q ||
      p.name.toLowerCase().indexOf(q) !== -1 ||
      (p.desc || "").toLowerCase().indexOf(q) !== -1 ||
      categoryName(p.category).toLowerCase().indexOf(q) !== -1;
    return inCat && inQuery;
  });

  if (state.sort === "price-asc") list.sort((a, b) => a.price - b.price);
  else if (state.sort === "price-desc") list.sort((a, b) => b.price - a.price);
  else if (state.sort === "rating") list.sort((a, b) => b.rating - a.rating);
  else if (state.sort === "new") list.sort((a, b) => String(b.id).localeCompare(String(a.id)));
  else list.sort((a, b) => (b.sold || 0) - (a.sold || 0));
  return list;
}

function categoryName(id) {
  const c = STORE_DATA.categories.find((x) => x.id === id);
  return c ? c.name : "";
}

function productCard(p) {
  const discount = p.oldPrice && p.oldPrice > p.price
    ? Math.round((1 - p.price / p.oldPrice) * 100)
    : 0;
  const out = Number(p.stock) <= 0;
  return (
    '<article class="pcard" data-id="' + p.id + '">' +
      '<div class="pcard__media" data-open="' + p.id + '" style="background:' + gradientOf(p) + '">' +
        (discount ? '<span class="badge">خصم ' + discount + "%</span>" : "") +
        (out ? '<span class="badge badge--stock">نفدت الكمية</span>' : "") +
        mediaInner(p, 74) +
      "</div>" +
      '<div class="pcard__body">' +
        '<span class="pcard__cat">' + escapeHtml(categoryName(p.category)) + "</span>" +
        '<h3 class="pcard__name" data-open="' + p.id + '">' + escapeHtml(p.name) + "</h3>" +
        '<div class="pcard__rating">' + stars(p.rating) +
          "<span>تقييم " + (p.rating || 0) + "</span>" +
          '<span class="dot"></span>' +
          "<span>بيع " + (p.sold || 0) + "</span></div>" +
        '<div class="pcard__foot">' +
          '<div class="price"><strong>' + money(p.price) + "</strong>" +
            (p.oldPrice && p.oldPrice > p.price ? "<del>" + money(p.oldPrice) + "</del>" : "") +
          "</div>" +
          '<button class="add-btn" data-add="' + p.id + '" ' + (out ? "disabled" : "") +
            ' title="أضف للسلة" aria-label="أضف ' + escapeHtml(p.name) + ' للسلة">' +
            (out
              ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 12h14"/></svg>'
              : icon("plus", 18)) +
          "</button>" +
        "</div>" +
      "</div>" +
    "</article>"
  );
}

function renderProducts() {
  const list = visibleProducts();
  const grid = document.getElementById("product-grid");
  const count = document.getElementById("products-count");

  grid.innerHTML = list.length
    ? list.map(productCard).join("")
    : '<div class="empty"><strong>مفيش نتايج للبحث ده</strong>جرّب كلمة تانية أو اختار قسم مختلف.</div>';

  const total = DB.products().length;
  count.textContent = state.query
    ? "لقينا " + list.length + " منتج لـ «" + state.query + "»"
    : list.length + " منتج متاح — من إجمالي " + total + " في المتجر";
  renderCategories();
}

/* ---------------- السلة ---------------- */
function renderCartBadge() {
  const totals = cartTotals();
  const badge = document.getElementById("cart-count");
  if (totals.count > 0) {
    badge.textContent = totals.count;
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

function renderCart() {
  const body = document.getElementById("cart-body");
  const foot = document.getElementById("cart-foot");
  const totals = cartTotals();
  const settings = DB.settings();

  if (!totals.lines.length) {
    body.innerHTML =
      '<div class="empty" style="border:0;padding:50px 10px">' +
        icon("cart", 42, "muted-ico") +
        '<strong style="margin-top:14px">السلة فاضية</strong>' +
        "<span>اختار منتج من المتجر وابدأ التسوق.</span>" +
        '<div style="margin-top:18px"><button class="btn btn--soft" data-close-cart>شوف المنتجات</button></div>' +
      "</div>";
    foot.innerHTML = "";
    renderCartBadge();
    return;
  }

  let bar = "";
  if (settings.freeShippingOver > 0) {
    const remaining = settings.freeShippingOver - totals.subtotal;
    const pct = Math.min(100, Math.round((totals.subtotal / settings.freeShippingOver) * 100));
    bar =
      '<div class="ship-bar">' +
        (remaining > 0
          ? "باقي <strong>" + money(remaining) + "</strong> وتحصل على شحن مجاني"
          : '<span class="free-tag">مبروك! الشحن مجاني على الطلب ده</span>') +
        '<div class="ship-bar__track"><div class="ship-bar__fill" style="width:' + pct + '%"></div></div>' +
      "</div>";
  }

  body.innerHTML =
    bar +
    totals.lines
      .map(
        (l) =>
          '<div class="cart-line">' +
            '<div class="cart-line__img" style="background:' + gradientOf(l.product) + '">' +
              mediaInner(l.product, 30) +
            "</div>" +
            '<div><div class="cart-line__name">' + escapeHtml(l.product.name) + "</div>" +
              '<div class="cart-line__price">' + money(l.product.price) + " للقطعة" +
              " — <strong>" + money(l.lineTotal) + "</strong></div></div>" +
            '<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">' +
              '<div class="qty">' +
                '<button data-qty="' + l.product.id + '" data-step="1" aria-label="زيادة">' + icon("plus", 14) + "</button>" +
                "<span>" + l.qty + "</span>" +
                '<button data-qty="' + l.product.id + '" data-step="-1" aria-label="تقليل">' + icon("minus", 14) + "</button>" +
              "</div>" +
              '<button class="cart-line__remove" data-remove="' + l.product.id + '" aria-label="حذف">' + icon("trash", 16) + "</button>" +
            "</div>" +
          "</div>"
      )
      .join("");

  foot.innerHTML =
    '<div class="sum-row"><span>الإجمالي الفرعي</span><span>' + money(totals.subtotal) + "</span></div>" +
    '<div class="sum-row"><span>الشحن</span><span>' +
      (totals.shipping === 0 ? '<span class="free-tag">مجاني</span>' : money(totals.shipping)) +
    "</span></div>" +
    '<div class="sum-row sum-row--total"><span>الإجمالي</span><span>' + money(totals.total) + "</span></div>" +
    '<button class="btn btn--primary btn--block btn--lg" id="go-checkout" style="margin-top:14px">' +
      "إتمام الطلب" + icon("arrow", 17) + "</button>" +
    '<p style="text-align:center;font-size:11.6px;color:var(--muted);margin-top:10px">الدفع عند الاستلام متاح لكل المحافظات</p>';

  renderCartBadge();
}

function addToCart(productId, qty) {
  const products = DB.products();
  const p = products.find((x) => x.id === productId);
  if (!p) return;
  if (Number(p.stock) <= 0) {
    toast("المنتج ده نفدت كميته حاليًا", "bad");
    return;
  }
  const cart = DB.cart();
  const existing = cart.find((i) => i.productId === productId);
  const currentQty = existing ? existing.qty : 0;
  const nextQty = currentQty + (qty || 1);
  if (nextQty > Number(p.stock)) {
    toast("المتاح من المنتج ده " + p.stock + " قطعة بس", "bad");
    return;
  }
  if (existing) existing.qty = nextQty;
  else cart.push({ productId: productId, qty: qty || 1 });
  DB.saveCart(cart);
  renderCart();
  renderCartBadge();
  toast("تمت الإضافة للسلة");
}

function changeQty(productId, step) {
  const cart = DB.cart();
  const item = cart.find((i) => i.productId === productId);
  if (!item) return;
  const products = DB.products();
  const p = products.find((x) => x.id === productId);
  const next = item.qty + step;
  if (next <= 0) {
    removeFromCart(productId);
    return;
  }
  if (p && next > Number(p.stock)) {
    toast("المتاح من المنتج ده " + p.stock + " قطعة بس", "bad");
    return;
  }
  item.qty = next;
  DB.saveCart(cart);
  renderCart();
}

function removeFromCart(productId) {
  DB.saveCart(DB.cart().filter((i) => i.productId !== productId));
  renderCart();
  renderCartBadge();
}

/* ---------------- تفاصيل المنتج ---------------- */
function openProduct(id) {
  const p = DB.products().find((x) => x.id === id);
  if (!p) return;
  const discount = p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const out = Number(p.stock) <= 0;
  document.getElementById("product-modal-content").innerHTML =
    '<div class="pd">' +
      '<div class="pd__media" style="background:' + gradientOf(p) + '">' +
        mediaInner(p, 140) +
      "</div>" +
      '<div class="pd__body">' +
        '<span class="pcard__cat">' + escapeHtml(categoryName(p.category)) + "</span>" +
        "<h3>" + escapeHtml(p.name) + "</h3>" +
        '<div class="pd__meta">' + stars(p.rating) + "<span>تقييم " + p.rating + " من 5</span>" +
          '<span class="dot"></span>' +
          "<span>بيع " + (p.sold || 0) + " قطعة</span></div>" +
        '<p class="pd__desc">' + escapeHtml(p.desc) + "</p>" +
        '<ul class="pd__features">' +
          (p.features || []).map((f) => "<li>" + icon("check", 15) + escapeHtml(f) + "</li>").join("") +
        "</ul>" +
        '<div class="pd__price"><strong>' + money(p.price) + "</strong>" +
          (p.oldPrice && p.oldPrice > p.price ? "<del>" + money(p.oldPrice) + "</del>" : "") +
          (discount ? '<span class="pill pill--bad">وفّر ' + discount + "%</span>" : "") +
        "</div>" +
        '<div class="pd__meta"><span>' +
          (out
            ? '<span class="pill pill--bad">نفدت الكمية</span>'
            : '<span class="pill pill--ok">متاح — ' + p.stock + " قطعة في المخزن</span>") +
        "</span><span>توصيل 24-48 ساعة</span></div>" +
        '<div class="pd__buy">' +
          '<div class="qty" style="height:44px">' +
            '<button data-pd-step="1" aria-label="زيادة">' + icon("plus", 14) + "</button>" +
            '<span id="pd-qty">1</span>' +
            '<button data-pd-step="-1" aria-label="تقليل">' + icon("minus", 14) + "</button>" +
          "</div>" +
          '<button class="btn btn--primary btn--lg" data-add="' + p.id + '" data-qty-from-pd="1" ' +
            (out ? "disabled" : "") + ">" + icon("cart", 17) + " أضف للسلة</button>" +
        "</div>" +
      "</div>" +
    "</div>";
  openModal("product-modal");
}

/* ---------------- إتمام الطلب ---------------- */
function renderCheckout() {
  const totals = cartTotals();
  const settings = DB.settings();
  if (!totals.lines.length) {
    closeModal("checkout-modal");
    toast("السلة فاضية", "bad");
    return;
  }

  document.getElementById("checkout-content").innerHTML =
    '<div class="checkout">' +
      '<div class="checkout__form">' +
        "<h3>بيانات التوصيل</h3>" +
        '<p class="hint">املأ البيانات وطلبك هيوصل خلال 24 لـ 48 ساعة.</p>' +
        '<form id="checkout-form" novalidate>' +
          '<div class="form-grid">' +
            '<div class="field field--full" data-field="name">' +
              '<label for="f-name">الاسم بالكامل <span class="req">*</span></label>' +
              '<input id="f-name" name="name" type="text" placeholder="مثال: أحمد محمد علي" autocomplete="name">' +
              '<span class="field__error">اكتب الاسم بالكامل (3 حروف على الأقل)</span>' +
            "</div>" +
            '<div class="field" data-field="phone">' +
              '<label for="f-phone">رقم الموبايل <span class="req">*</span></label>' +
              '<input id="f-phone" name="phone" type="tel" placeholder="01xxxxxxxxx" inputmode="numeric" autocomplete="tel">' +
              '<span class="field__error">رقم مصري صحيح من 11 رقم (010/011/012/015)</span>' +
            "</div>" +
            '<div class="field" data-field="gov">' +
              '<label for="f-gov">المحافظة <span class="req">*</span></label>' +
              '<select id="f-gov" name="gov"><option value="">اختار المحافظة</option>' +
                GOVERNORATES.map((g) => '<option value="' + g + '">' + g + "</option>").join("") +
              "</select>" +
              '<span class="field__error">اختار المحافظة</span>' +
            "</div>" +
            '<div class="field field--full" data-field="address">' +
              '<label for="f-address">العنوان بالتفصيل <span class="req">*</span></label>' +
              '<input id="f-address" name="address" type="text" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة" autocomplete="street-address">' +
              '<span class="field__error">اكتب عنوان واضح (8 حروف على الأقل)</span>' +
            "</div>" +
            '<div class="field field--full">' +
              '<label>طريقة الدفع</label>' +
              '<div class="pay-options">' +
                '<label class="pay-option is-selected"><input type="radio" name="payment" value="cod" checked>' +
                  "<span>" + PAYMENTS.cod + "<small>ادفع للمندوب لما الطلب يوصلك</small></span></label>" +
                '<label class="pay-option"><input type="radio" name="payment" value="card">' +
                  "<span>" + PAYMENTS.card + "<small>فيزا / ماستركارد — بيتم التأكيد بالتليفون</small></span></label>" +
                '<label class="pay-option"><input type="radio" name="payment" value="wallet">' +
                  "<span>" + PAYMENTS.wallet + "<small>فودافون كاش / إنستاباي</small></span></label>" +
              "</div>" +
            "</div>" +
            '<div class="field field--full">' +
              '<label for="f-notes">ملاحظات على الطلب (اختياري)</label>' +
              '<textarea id="f-notes" name="notes" placeholder="مثال: اتصل قبل التوصيل، أو التوصيل بعد 6 م"></textarea>' +
            "</div>" +
          "</div>" +
          '<button type="submit" class="btn btn--primary btn--lg btn--block" style="margin-top:20px">' +
            icon("check", 18) + " تأكيد الطلب — " + money(totals.total) + "</button>" +
          '<p style="text-align:center;font-size:11.8px;color:var(--muted);margin-top:10px">' +
            "بالضغط على تأكيد الطلب أنت موافق على سياسة الاستبدال والضمان.</p>" +
        "</form>" +
      "</div>" +
      '<aside class="checkout__summary">' +
        "<h4>ملخص الطلب (" + totals.count + " قطعة)</h4>" +
        totals.lines
          .map(
            (l) =>
              '<div class="mini-line">' +
                '<div class="mini-line__img" style="background:' + gradientOf(l.product) + '">' +
                  mediaInner(l.product, 20) + "</div>" +
                '<div class="mini-line__name">' + escapeHtml(l.product.name) +
                  '<div class="mini-line__qty">الكمية: ' + l.qty + "</div></div>" +
                "<strong>" + money(l.lineTotal) + "</strong>" +
              "</div>"
          )
          .join("") +
        '<div style="margin-top:14px">' +
          '<div class="sum-row"><span>الإجمالي الفرعي</span><span>' + money(totals.subtotal) + "</span></div>" +
          '<div class="sum-row"><span>الشحن</span><span>' +
            (totals.shipping === 0 ? '<span class="free-tag">مجاني</span>' : money(totals.shipping)) +
          "</span></div>" +
          '<div class="sum-row sum-row--total"><span>الإجمالي</span><span>' + money(totals.total) + "</span></div>" +
        "</div>" +
        '<div class="ship-bar" style="margin-top:16px;background:#fff">' +
          icon("truck", 16) + " التوصيل المتوقع: " + "24-48 ساعة" +
        "</div>" +
        '<div class="ship-bar" style="background:#fff">' +
          icon("shield", 16) + " ضمان سنة واستبدال خلال 14 يوم" +
        "</div>" +
      "</aside>" +
    "</div>";

  wireCheckout();
  openModal("checkout-modal");
}

function setError(field, on) {
  const box = document.querySelector('[data-field="' + field + '"]');
  if (box) box.classList.toggle("has-error", !!on);
}

function validPhone(raw) {
  let v = String(raw || "").replace(/[\s\-()]/g, "");
  if (v.startsWith("+20")) v = "0" + v.slice(3);
  else if (v.startsWith("0020")) v = "0" + v.slice(4);
  else if (v.startsWith("20") && v.length === 12) v = "0" + v.slice(2);
  return /^01[0125][0-9]{8}$/.test(v) ? v : null;
}

function clearCheckoutError() {
  const box = document.getElementById("checkout-error");
  if (box) box.remove();
}

function showCheckoutError(message) {
  const form = document.getElementById("checkout-form");
  if (!form) {
    toast(message, "bad");
    return;
  }
  clearCheckoutError();
  const box = document.createElement("div");
  box.id = "checkout-error";
  box.className = "checkout-error";
  box.innerHTML = icon("info", 17) + "<span>" + escapeHtml(message) + "</span>";
  form.insertBefore(box, form.firstChild);
  box.scrollIntoView({ behavior: "smooth", block: "center" });
  toast(message, "bad");
}

function wireCheckout() {
  const form = document.getElementById("checkout-form");
  qsa(".pay-option input", form).forEach((input) => {
    input.addEventListener("change", () => {
      qsa(".pay-option", form).forEach((o) => o.classList.remove("is-selected"));
      input.closest(".pay-option").classList.add("is-selected");
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const phoneRaw = form.phone.value.trim();
    const gov = form.gov.value;
    const address = form.address.value.trim();
    const notes = form.notes.value.trim();
    const payment = (form.querySelector("input[name='payment']:checked") || {}).value || "cod";

    const phone = validPhone(phoneRaw);
    let ok = true;
    setError("name", name.length < 3); if (name.length < 3) ok = false;
    setError("phone", !phone); if (!phone) ok = false;
    setError("gov", !gov); if (!gov) ok = false;
    setError("address", address.length < 8); if (address.length < 8) ok = false;

    if (!ok) {
      const firstError = form.querySelector(".field.has-error input, .field.has-error select");
      if (firstError) firstError.focus();
      toast("راجع البيانات الناقصة بالأحمر", "bad");
      return;
    }

    const totals = cartTotals();

    // تأكيد إن الكمية المطلوبة موجودة فعلًا (السيرفر مش بيتحقق من المخزون)
    const overStock = totals.lines.filter((l) => l.qty > Number(l.product.stock || 0));
    if (overStock.length) {
      showCheckoutError("الكمية المطلوبة من «" + overStock[0].product.name + "» أكبر من المتاح — عدّل السلة.");
      return;
    }

    const client = supabaseClient();
    if (!client) {
      showCheckoutError("مش قادر أوصل للسيرفر دلوقتي — اتأكد من النت وجرّب تاني. سلة حضرتك زي ما هي.");
      return;
    }

    const btn = form.querySelector("button[type=submit]");
    const btnHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "بيتم إرسال الطلب...";
    clearCheckoutError();

    try {
      const { data, error } = await client.rpc("place_order", {
        payload: {
          customer_name: name,
          customer_phone: phone,
          governorate: gov,
          address: address,
          notes: notes,
          payment_method: payment,
          items: totals.lines.map((l) => ({ product_id: l.product.id, qty: l.qty })),
        },
      });
      if (error) throw new Error(error.message || "");

      DB.saveCart([]);
      renderCart();
      renderCartBadge();
      renderProducts();
      closeModal("checkout-modal");
      showSuccess({
        number: data.order_number,
        total: Number(data.total) || totals.total,
        phone: phone,
        payment: payment,
      });
    } catch (err) {
      showCheckoutError(friendlyOrderError(err && err.message));
    } finally {
      btn.disabled = false;
      btn.innerHTML = btnHtml;
    }
  });
}

function showSuccess(order) {
  document.getElementById("success-content").innerHTML =
    '<div class="success__ico">' + icon("check", 38) + "</div>" +
    "<h3>تم استلام طلبك بنجاح</h3>" +
    "<p>شكرًا ليك! هنكلمك على " + escapeHtml(order.phone) + " لتأكيد الطلب قبل الشحن.</p>" +
    '<div class="order-no">' + icon("box", 18) + " رقم الطلب: " + escapeHtml(order.number) + "</div>" +
    '<p style="font-size:13px">الإجمالي: <strong>' + money(order.total) + "</strong></p>" +
    '<p style="font-size:12.5px;color:var(--muted)">طريقة الدفع: ' +
      escapeHtml(PAYMENTS[order.payment] || "") + "</p>" +
    '<div class="success__actions">' +
      '<button class="btn btn--primary" data-close="success-modal" data-continue-shopping>' +
        icon("cart", 17) + " كمّل التسوق</button>" +
      '<button class="btn btn--ghost" data-close="success-modal">إغلاق</button>' +
    "</div>";
  openModal("success-modal");
}

/* ---------------- الأحداث ---------------- */
function wireEvents() {
  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) {
      const id = add.getAttribute("data-add");
      let qty = 1;
      if (add.hasAttribute("data-qty-from-pd")) {
        qty = parseInt(document.getElementById("pd-qty").textContent, 10) || 1;
        closeModal("product-modal");
      }
      addToCart(id, qty);
      openCart();
      return;
    }

    const open = e.target.closest("[data-open]");
    if (open) { openProduct(open.getAttribute("data-open")); return; }

    const qtyBtn = e.target.closest("[data-qty]");
    if (qtyBtn) { changeQty(qtyBtn.getAttribute("data-qty"), parseInt(qtyBtn.getAttribute("data-step"), 10)); return; }

    const rm = e.target.closest("[data-remove]");
    if (rm) { removeFromCart(rm.getAttribute("data-remove")); toast("تم حذف المنتج من السلة"); return; }

    const cat = e.target.closest("[data-cat]");
    if (cat) {
      state.category = cat.getAttribute("data-cat");
      renderProducts();
      return;
    }

    const closer = e.target.closest("[data-close]");
    if (closer) {
      closeModal(closer.getAttribute("data-close"));
      if (closer.hasAttribute("data-continue-shopping")) {
        const target = document.getElementById("products");
        if (target) target.scrollIntoView({ behavior: "smooth" });
      }
      return;
    }

    if (e.target.closest("[data-close-cart]")) {
      closeCart();
      document.getElementById("products").scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (e.target.id === "go-checkout") {
      closeCart();
      renderCheckout();
      return;
    }

    if (e.target.id === "cart-btn") { openCart(); return; }
    if (e.target.id === "cart-close") { closeCart(); return; }
    if (e.target.id === "overlay") { closeCart(); return; }

    // إغلاق المودال بالضغط على الخلفية
    if (e.target.classList.contains("modal")) closeModal(e.target.id);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      qsa(".modal.is-open").forEach((m) => closeModal(m.id));
      closeCart();
    }
  });

  const search = document.getElementById("search-input");
  search.addEventListener("input", () => {
    state.query = search.value;
    renderProducts();
  });

  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderProducts();
  });

  // عدّاد الكمية في نافذة المنتج
  document.addEventListener("click", (e) => {
    const step = e.target.closest("[data-pd-step]");
    if (!step) return;
    const box = document.getElementById("pd-qty");
    if (!box) return;
    let v = parseInt(box.textContent, 10) || 1;
    v += parseInt(step.getAttribute("data-pd-step"), 10);
    if (v < 1) v = 1;
    if (v > 20) v = 20;
    box.textContent = v;
  });
}

/* ---------------- التشغيل ---------------- */
document.addEventListener("DOMContentLoaded", async () => {
  // أول رسم بالبيانات المحلية (سريع ومفيش شاشة فاضية)
  bindSettings();
  renderCategories();
  renderProducts();
  renderCart();
  renderCartBadge();
  wireEvents();

  // بعدها بنجيب المنتجات والإعدادات الحقيقية من الباك إند
  const ok = await loadStore();
  if (ok) refreshStorefront();
});
