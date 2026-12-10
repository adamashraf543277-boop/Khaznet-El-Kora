// ============================================================
// 1) PUT YOUR SUPABASE VALUES HERE
//    Supabase dashboard > Project Settings > API
//    Use the "anon" / "publishable" key. NEVER the service_role key.
// ============================================================
const SUPABASE_URL = "https://dpmkdcsqpzjxouutflsq.supabase.co";
const SUPABASE_KEY = "sb_publishable_m1TQ47fR_xkTpKttZCIDyQ_LZE3eQqe";

// The website name shown in the top bar. Change it here.
const SITE_NAME = "Khaznet El Kora";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Card makers and product lines shown as suggestions in the forms.
// You can still type anything else. Add your own names to these lists.
const COMPANIES = ["Panini", "Topps", "Upper Deck", "Futera", "Merlin", "Donruss", "Leaf", "Score", "Fleer", "Pro Set"];
const SETS = [
  "Prizm", "Select", "Mosaic", "Chronicles", "Donruss", "Adrenalyn XL", "Match Attax",
  "Chrome", "Stadium Club", "Finest", "Premier League", "Champions League", "Sticker",
];

// ---------- small helpers ----------
const $ = (selector) => document.querySelector(selector);

// Build an element safely (text is never parsed as HTML)
function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  kids.flat().forEach((kid) => kid && node.append(kid));
  return node;
}

function fillDatalist(id, values) {
  const list = document.getElementById(id);
  if (list) list.replaceChildren(...values.map((v) => el("option", { value: v })));
}

function money(n) {
  return "$" + Number(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function moneyRange(low, high) {
  const lo = low == null ? null : Number(low);
  const hi = high == null ? null : Number(high);
  if (lo == null && hi == null) return "";
  if (lo == null || hi == null || lo === hi) return money(lo ?? hi);
  return money(lo) + " – " + money(hi);
}

function priceText(c) {
  return moneyRange(c.price_low, c.price_high);
}

function soldLink(c) {
  const q = encodeURIComponent([c.player_name, c.company, c.card_set, c.card_year, "card"].filter(Boolean).join(" "));
  return "https://www.ebay.com/sch/i.php?_nkw=" + q + "&LH_Sold=1&LH_Complete=1";
}

// ---------- accounts ----------
async function getProfile(userId) {
  const { data } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  return data;
}

async function logout() {
  await db.auth.signOut();
  window.location.href = "index.html";
}

// Call this first on every page after login.
// - sends you to the login page if nobody is signed in
// - signs out accounts that the admin disabled
// - options.admin = true: only admins may open the page
async function initPage(active, options = {}) {
  const { data } = await db.auth.getSession();
  if (!data.session) {
    window.location.href = "index.html";
    return new Promise(() => {}); // stop the page script
  }
  const user = data.session.user;
  const profile = await getProfile(user.id);

  if (profile && profile.disabled) {
    await db.auth.signOut();
    window.location.href = "index.html?disabled=1";
    return new Promise(() => {});
  }
  if (options.admin && !(profile && profile.role === "admin")) {
    window.location.href = "cards.html";
    return new Promise(() => {});
  }

  renderNav(active, profile, user);
  return { user, profile };
}

function renderNav(active, profile, user) {
  const links = [
    { id: "cards", href: "cards.html", label: "My cards" },
    { id: "bulk", href: "bulk.html", label: "Add many" },
    { id: "friends", href: "friends.html", label: "Friends" },
    { id: "orders", href: "orders.html", label: "Orders" },
  ];
  if (profile && profile.role === "admin") links.push({ id: "admin", href: "admin.html", label: "Admin" });

  const nav = el(
    "nav",
    {},
    links.map((l) => el("a", { href: l.href, text: l.label, ...(l.id === active ? { "aria-current": "page" } : {}) })),
    el("span", { class: "who", text: (profile && profile.username) || user.email }),
    el("button", { type: "button", text: "Log out", onclick: logout })
  );
  $("#topbar").replaceChildren(el("div", { class: "brand", text: SITE_NAME }), nav);

  // show how many buy requests are waiting for me, e.g. "Orders (2)"
  db.from("orders")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", user.id)
    .eq("status", "pending")
    .then(({ count }) => {
      const link = document.querySelector('#topbar a[href="orders.html"]');
      if (count && link) link.textContent = "Orders (" + count + ")";
    });
}

// ---------- one card tile (used on every page) ----------
// options.onDelete: show a Delete button
// options.onBuy: show a Buy / Contact seller button (used when a friend views the cards)
function cardTile(c, options = {}) {
  const photo = c.photo_url
    ? el(
        "a",
        { href: c.photo_url, target: "_blank", rel: "noopener", title: "Open the full photo" },
        el("img", { src: c.photo_url, alt: "Photo of the " + c.player_name + " card", loading: "lazy" })
      )
    : el("span", { text: "No photo" });

  const detail = [c.company, c.card_set, c.card_year].filter(Boolean).join(" ");
  const price = priceText(c);

  return el(
    "article",
    { class: "card" },
    el("div", { class: "photo" }, photo),
    el(
      "div",
      { class: "info" },
      el("h3", { text: c.player_name }),
      c.club && el("div", { class: "club", text: c.club }),
      c.nationality && el("div", { class: "detail", text: c.nationality }),
      detail && el("div", { class: "detail", text: detail }),
      price && el("div", { class: "price", text: price }),
      price && c.price_source && el("div", { class: "price-note", text: c.price_source }),
      el(
        "div",
        { class: "actions" },
        options.onBuy && el("button", { type: "button", text: price ? "Buy" : "Contact seller", onclick: () => options.onBuy(c) }),
        el("a", { class: "btn ghost", href: soldLink(c), target: "_blank", rel: "noopener", text: "Sold prices" }),
        options.onDelete && el("button", { type: "button", class: "danger", text: "Delete", onclick: () => options.onDelete(c) })
      )
    )
  );
}

// ---------- Buy / Contact seller window ----------
// The buyer picks a price inside the seller's range, says where to receive the card,
// and the request goes to the seller's Orders page.
function openOrderDialog(card, sellerName) {
  const lowRaw = card.price_low != null ? card.price_low : card.price_high;
  const highRaw = card.price_high != null ? card.price_high : card.price_low;
  const hasRange = lowRaw != null && highRaw != null;
  const lo = hasRange ? Math.min(Number(lowRaw), Number(highRaw)) : null;
  const hi = hasRange ? Math.max(Number(lowRaw), Number(highRaw)) : null;
  const fixed = hasRange && lo === hi;

  const dlg = el("dialog", { class: "dialog", "aria-labelledby": "ord-title" });
  const say = (text, type = "") => {
    note.textContent = text;
    note.className = "msg " + type;
  };

  const price = el("input", {
    id: "ord-price",
    type: "number",
    step: "0.01",
    min: hasRange ? String(lo) : "0",
    ...(hasRange ? { max: String(hi) } : {}),
    required: "",
  });
  if (hasRange) price.value = String(lo);
  if (fixed) price.readOnly = true;

  const slider =
    hasRange && !fixed
      ? el("input", { type: "range", min: String(lo), max: String(hi), step: "any", value: String(lo), "aria-label": "Slide to choose the price" })
      : null;
  if (slider) {
    slider.addEventListener("input", () => (price.value = String(Math.round(Number(slider.value) * 100) / 100)));
    price.addEventListener("input", () => (slider.value = price.value));
  }

  const place = el("input", { id: "ord-place", type: "text", maxlength: "200", required: "", placeholder: "Where do you want to receive the card?" });
  const message = el("input", { id: "ord-msg", type: "text", maxlength: "500", placeholder: "A note or your phone number" });
  const note = el("p", { class: "msg", "aria-live": "polite" });
  const send = el("button", { type: "submit", text: "Send request" });
  const cancel = el("button", { type: "button", class: "ghost", text: "Cancel", onclick: () => dlg.close() });

  const range = !hasRange
    ? "The seller has not set a price. Offer an amount."
    : fixed
    ? "Price: " + money(lo)
    : "Choose a price between " + money(lo) + " and " + money(hi) + ".";

  const form = el(
    "form",
    { novalidate: "" },
    el("h2", { id: "ord-title", text: card.player_name }),
    el("p", { class: "meta", text: "Seller: " + sellerName }),
    el("p", { text: range }),
    el("div", { class: "field" }, el("label", { for: "ord-price", text: "Your price ($)" }), price, slider),
    el("div", { class: "field" }, el("label", { for: "ord-place", text: "Place" }), place),
    el("div", { class: "field" }, el("label", { for: "ord-msg", text: "Message or phone (optional)" }), message),
    el("div", { class: "dialog-actions" }, send, cancel),
    note
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = Number(price.value);
    if (price.value === "" || !(value >= 0)) return say("Choose a price.", "error");
    if (hasRange && (value < lo || value > hi)) return say("Choose a price between " + money(lo) + " and " + money(hi) + ".", "error");
    if (!place.value.trim()) return say("Write the place where you want to receive the card.", "error");

    send.disabled = true;
    say("Sending...");
    const { error } = await db.rpc("create_order", {
      p_card_id: card.id,
      p_price: value,
      p_place: place.value.trim(),
      p_message: message.value.trim() || null,
    });
    if (error) {
      send.disabled = false;
      const duplicate = error.code === "23505" || /duplicate key/i.test(error.message);
      return say(duplicate ? "You already sent a request for this card. It is waiting for the seller." : error.message, "error");
    }

    form.replaceChildren(
      el("h2", { text: "Request sent" }),
      el("p", { text: sellerName + " will see your request on their Orders page. Follow it on your Orders page." }),
      el("div", { class: "dialog-actions" }, el("a", { class: "btn", href: "orders.html", text: "Go to Orders" }), el("button", { type: "button", class: "ghost", text: "Close", onclick: () => dlg.close() }))
    );
  });

  dlg.append(form);
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
