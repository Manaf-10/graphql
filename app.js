const DOMAIN = "https://learn.reboot01.com";
const SIGNIN_URL = DOMAIN + "/api/auth/signin";
const GRAPHQL_URL = DOMAIN + "/api/graphql-engine/v1/graphql";

const $ = (id) => document.getElementById(id);

/* ---------------- Queries ---------------- */

// Normal query
const USER_QUERY = `{
  user {
    id
    login
    attrs
    auditRatio
    totalUp
    totalDown
  }
}`;

// Query with arguments + nesting (transaction -> object)
const XP_QUERY = `query ($userId: Int!) {
  transaction(
    where: { userId: { _eq: $userId }, type: { _eq: "xp" } }
    order_by: { createdAt: asc }
  ) {
    amount
    createdAt
    path
    object { name type }
  }
}`;

// Nested query (progress -> object), filtered with arguments
const PROGRESS_QUERY = `{
  progress(where: { object: { type: { _eq: "project" } } }) {
    grade
    path
    object { name }
  }
}`;

/* ---------------- Helpers ---------------- */

const escapeHtml = (text) => {
  return String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
};

const formatXP = (bytes) => {
  if (bytes >= 1e6) return (bytes / 1e6).toFixed(2) + " MB";
  if (bytes >= 1e3) return (bytes / 1e3).toFixed(1) + " kB";
  return bytes + " B";
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString();
};

// Reads the user id from the JWT payload
const getUserId = (token) => {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return Number(JSON.parse(atob(payload)).sub);
};

// Module XP only: skip piscine exercises (but keep the piscine project itself)
const isModuleXP = (path) => {
  return path.includes("/bh-module/") && !/\/piscine-[^/]+\//.test(path);
};

/* ---------------- API ---------------- */

const signIn = async (identifier, password) => {
  const credentials = btoa(unescape(encodeURIComponent(identifier + ":" + password)));
  let res;
  try {
    res = await fetch(SIGNIN_URL, {
      method: "POST",
      headers: { Authorization: "Basic " + credentials },
    });
  } catch {
    throw new Error("Network error, please try again.");
  }
  if (!res.ok) throw new Error("Invalid username/email or password.");
  const token = await res.json();
  localStorage.setItem("jwt", token);
};

const graphql = async (query, variables = {}) => {
  const res = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + localStorage.getItem("jwt"),
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data;
};

/* ---------------- SVG graphs ---------------- */

// Line chart: cumulative XP over time
const lineChart = (points) => {
  if (points.length === 0) return "<p class='muted'>No data</p>";

  const W = 700, H = 280;
  const left = 70, right = 20, top = 20, bottom = 30;

  const t0 = points[0].date;
  const t1 = points[points.length - 1].date;
  const max = points[points.length - 1].total;

  const x = (t) => left + (t1 === t0 ? 0 : (t - t0) / (t1 - t0)) * (W - left - right);
  const y = (v) => H - bottom - (v / max) * (H - top - bottom);

  const line = points.map((p) => `${x(p.date)},${y(p.total)}`).join(" ");
  const dots = points.map((p) => `
    <circle class="dot" cx="${x(p.date)}" cy="${y(p.total)}" r="3">
      <title>${escapeHtml(p.name)} (+${formatXP(p.amount)})
${formatDate(p.date)} - total ${formatXP(p.total)}</title>
    </circle>`).join("");

  return `
    <svg viewBox="0 0 ${W} ${H}">
      <line class="axis" x1="${left}" y1="${H - bottom}" x2="${W - right}" y2="${H - bottom}" />
      <line class="axis" x1="${left}" y1="${top}" x2="${left}" y2="${H - bottom}" />
      <text x="${left - 8}" y="${top + 4}" text-anchor="end">${formatXP(max)}</text>
      <text x="${left - 8}" y="${H - bottom}" text-anchor="end">0</text>
      <text x="${left}" y="${H - 8}">${formatDate(t0)}</text>
      <text x="${W - right}" y="${H - 8}" text-anchor="end">${formatDate(t1)}</text>
      <polyline class="line" points="${line}" />
      ${dots}
    </svg>`;
};

// Horizontal bar chart: items = [{ label, value }]
const barChart = (items, format = (v) => v) => {
  if (items.length === 0) return "<p class='muted'>No data</p>";

  const W = 700, rowH = 32, left = 180, right = 90;
  const H = items.length * rowH;
  const max = Math.max(...items.map((i) => i.value)) || 1;

  const rows = items.map((item, i) => {
    const w = (item.value / max) * (W - left - right);
    const yy = i * rowH;
    const label = item.label.length > 22 ? item.label.slice(0, 21) + "…" : item.label;
    return `
      <text x="${left - 10}" y="${yy + 20}" text-anchor="end">${escapeHtml(label)}</text>
      <rect class="bar" x="${left}" y="${yy + 6}" width="${w}" height="${rowH - 12}" rx="3">
        <title>${escapeHtml(item.label)}: ${format(item.value)}</title>
      </rect>
      <text x="${left + w + 8}" y="${yy + 20}">${format(item.value)}</text>`;
  }).join("");

  return `<svg viewBox="0 0 ${W} ${H}">${rows}</svg>`;
};

/* ---------------- Profile ---------------- */

const loadProfile = async () => {
  const token = localStorage.getItem("jwt");
  const userId = getUserId(token);

  const [userData, xpData, progressData] = await Promise.all([
    graphql(USER_QUERY),
    graphql(XP_QUERY, { userId }),
    graphql(PROGRESS_QUERY),
  ]);

  const user = userData.user[0];
  const attrs = user.attrs || {};

  // User info
  $("welcome").textContent = "Welcome, " + (attrs.firstName || user.login);
  $("user-info").innerHTML = `
    <p class="big">${escapeHtml(user.login)}</p>
    <p class="muted">${escapeHtml([attrs.firstName, attrs.lastName].filter(Boolean).join(" "))}</p>
    <p class="muted">${escapeHtml(attrs.email || "")}</p>
    <p class="muted">ID: ${user.id}</p>`;

  // XP
  const xp = xpData.transaction.filter((t) => isModuleXP(t.path));
  const totalXP = xp.reduce((sum, t) => sum + t.amount, 0);
  $("xp-total").textContent = formatXP(totalXP);

  // Audits
  $("audit-ratio").textContent = (user.auditRatio || 0).toFixed(1);

  // Projects pass / fail
  const graded = progressData.progress.filter((p) => p.grade !== null && p.path.includes("/bh-module/"));
  const passed = graded.filter((p) => p.grade >= 1).length;
  const failed = graded.length - passed;
  $("projects-count").textContent = passed + " passed";

  // Graph 1: XP over time
  let running = 0;
  const points = xp.map((t) => {
    running += t.amount;
    return {
      date: new Date(t.createdAt).getTime(),
      total: running,
      amount: t.amount,
      name: t.object ? t.object.name : t.path,
    };
  });
  $("graph-xp-time").innerHTML = lineChart(points);

  // Graph 2: XP by project
  const byProject = {};
  xp.forEach((t) => {
    const name = t.object ? t.object.name : t.path.split("/").pop();
    byProject[name] = (byProject[name] || 0) + t.amount;
  });
  const topProjects = Object.entries(byProject)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
  $("graph-xp-project").innerHTML = barChart(topProjects, formatXP);

  // Graph 3: Audits done vs received
  $("graph-audits").innerHTML = barChart([
    { label: "Done", value: user.totalUp || 0 },
    { label: "Received", value: user.totalDown || 0 },
  ], formatXP);

  // Graph 4: Pass vs fail
  $("graph-pass-fail").innerHTML = barChart([
    { label: "Pass", value: passed },
    { label: "Fail", value: failed },
  ]);
};

/* ---------------- Pages ---------------- */

const showLogin = () => {
  $("profile-page").classList.add("hidden");
  $("login-page").classList.remove("hidden");
};

const showProfile = async () => {
  $("login-page").classList.add("hidden");
  $("profile-page").classList.remove("hidden");
  $("welcome").textContent = "Loading...";
  try {
    await loadProfile();
  } catch (err) {
    // Usually an expired or invalid token
    logout();
    $("error").textContent = "Session expired, please log in again.";
  }
};

const logout = () => {
  localStorage.removeItem("jwt");
  $("password").value = "";
  showLogin();
};

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("error").textContent = "";
  try {
    await signIn($("identifier").value.trim(), $("password").value);
    showProfile();
  } catch (err) {
    $("error").textContent = err.message;
  }
});

$("logout").addEventListener("click", logout);

// Start
if (localStorage.getItem("jwt")) showProfile();
else showLogin();
