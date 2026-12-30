const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem("token") ?? "";

async function api(path, method = "GET", body) {
  const res = await fetch(`/admin/api/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

/** Runs an action, reports the outcome, then reloads. */
async function run(action, done) {
  try { await action(); await load(); $("msg").textContent = done ?? ""; }
  catch (e) { $("msg").textContent = `Failed: ${e.message}`; }
}

// textContent only: names and emails come from users
function row(cells, buttons) {
  const tr = document.createElement("tr");
  for (const c of cells) tr.insertCell().textContent = c;
  const actions = tr.insertCell();
  for (const [text, onclick] of buttons) actions.append(Object.assign(document.createElement("button"), { textContent: text, onclick }));
  return tr;
}

function keyStatus(k) {
  const state = !k.enabled ? "Off" : k.cooldown_until > Date.now()
    ? `Paused until ${new Date(k.cooldown_until).toLocaleTimeString()}` : "On";
  return k.last_error ? `${state} (${k.last_error})` : state;
}

async function loadUsers() {
  const { users } = await api(`users?q=${encodeURIComponent($("q").value)}`);
  $("users").replaceChildren(...users.map((u) => row(
    [u.name || "(no name)", u.email, u.plan_expires_at > Date.now() ? new Date(u.plan_expires_at).toLocaleDateString() : "Free"],
    [
      ["Add 30 days", () => run(() => api(`users/${u.id}/subscription`, "POST", { days: 30 }), "Added 30 days")],
      ["Add 365 days", () => run(() => api(`users/${u.id}/subscription`, "POST", { days: 365 }), "Added 365 days")],
      ["End plan", () => confirm(`End the plan for ${u.name || u.email}?`) && run(() => api(`users/${u.id}/subscription`, "POST", { days: 0 }), "Plan ended")],
      [u.blocked ? "Unblock" : "Block", () => run(() => api(`users/${u.id}`, "PATCH", { blocked: !u.blocked }), "Saved")],
    ])));
}

let library = { books: [], lessons: [] };

async function loadLibrary() {
  library = await api("library");
  const all = [...library.books, ...library.lessons];
  const fill = (id, values, label) => {
    const before = $(id).value;
    $(id).replaceChildren(...values.map((v) => new Option(label(v), v)));
    if (values.map(String).includes(before)) $(id).value = before;
  };
  fill("year", [...new Set(all.map((x) => x.year))].sort().reverse(), (y) => y);
  fill("class", [...new Set(all.map((x) => x.class))].sort((a, b) => a - b), (c) => (c === 9 ? "9–10" : c));
  $("libraryStats").textContent = `${library.books.length} books and ${library.lessons.length} lessons saved. Lessons are saved when a student's question first needs them. For lessons, class 11 also covers 12.`;
  showLibrary();
}

function showLibrary() {
  const chosen = (x) => x.year === $("year").value && String(x.class) === $("class").value;
  const open = (label, link) => (/^https?:\/\//.test(link) ? [[label, () => window.open(link, "_blank", "noopener")]] : []);
  $("books").replaceChildren(...library.books.filter(chosen).map((b) =>
    row([b.session ? `${b.name} (${b.session})` : b.name, b.name_en], [...open("PDF", b.link), ...open("English PDF", b.link_en)])));
  $("lessons").replaceChildren(...library.lessons.filter(chosen).map((l) =>
    row([l.title, new Date(l.fetched_at).toLocaleDateString(), l.uses], [["Read", () => read(l)]])));
}

async function read(l) {
  try {
    const { title, text } = await api(`library/lesson?year=${l.year}&key=${encodeURIComponent(l.key)}`);
    $("readerTitle").textContent = title;
    $("readerText").textContent = text;
    $("reader").showModal();
  } catch (e) { $("msg").textContent = `Failed: ${e.message}`; }
}

async function load() {
  const o = await api("overview");
  $("stats").textContent = `${o.devices} devices, ${o.users} users, ${o.subscribers} subscribers. Today: ${o.freeToday} of ${o.freeCap} free messages, ${o.paidToday} paid. Porio sign-in is ${o.signInEnabled ? "on" : "off"}.`;
  $("keys").replaceChildren(...o.keys.map((k) => row([k.provider, k.label, `…${k.last4}`, keyStatus(k)], [
    [k.enabled ? "Turn off" : "Turn on", () => run(() => api(`keys/${k.id}`, "PATCH", { enabled: !k.enabled }), "Saved")],
    ["Delete", () => confirm("Delete this key?") && run(() => api(`keys/${k.id}`, "DELETE"), "Key deleted")],
  ])));
  if (!$("provider").options.length) for (const p of o.providers) $("provider").add(new Option(p));
  $("free").value = o.routes.free.join("\n");
  $("paid").value = o.routes.paid.join("\n");
  await Promise.all([loadUsers(), loadLibrary()]);
  $("login").hidden = true;
  $("main").hidden = false;
}

const lines = (id) => $(id).value.split("\n").map((s) => s.trim()).filter(Boolean);
const onSubmit = (id, fn) => $(id).addEventListener("submit", (e) => { e.preventDefault(); fn(); });
onSubmit("login", () => { token = $("token").value; sessionStorage.setItem("token", token); run(async () => {}); });
onSubmit("addKey", () => run(async () => {
  await api("keys", "POST", { provider: $("provider").value, label: $("label").value, key: $("key").value });
  $("key").value = $("label").value = "";
}, "Key added"));
onSubmit("routes", () => run(() => api("routes", "PUT", { free: lines("free"), paid: lines("paid") }), "Models saved"));
$("year").addEventListener("change", showLibrary);
$("class").addEventListener("change", showLibrary);
$("refresh").addEventListener("click", () => {
  $("msg").textContent = "Reading nctb.gov.bd, about 15 seconds…";
  run(() => api("library/refresh", "POST"), "Book list updated");
});
onSubmit("search", () => run(loadUsers));
if (token) run(async () => {});
