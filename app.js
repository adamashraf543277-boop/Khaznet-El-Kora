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
}

// ---------- one card tile (used on every page) ----------
// options.onDelete: show a Delete button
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
        el("a", { class: "btn ghost", href: soldLink(c), target: "_blank", rel: "noopener", text: "Sold prices" }),
        options.onDelete && el("button", { type: "button", class: "danger", text: "Delete", onclick: () => options.onDelete(c) })
      )
    )
  );
}
