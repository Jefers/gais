// Gordon AI Services PWA — mobile-first operating dashboard.
// Hash routing + bottom tab bar + service worker + install prompt.

import "./style.css";
import { store } from "./store";
import type { AppState } from "./types";
import { renderOverview } from "./views/overview";
import { renderLeads } from "./views/leads";
import { renderPipeline } from "./views/pipeline";
import { renderPilots } from "./views/pilots";
import { renderTasks } from "./views/tasks";
import { renderCalendar } from "./views/calendar";
import { renderInvoices } from "./views/invoices";
import { renderReadiness } from "./views/readiness";
import { renderSettings } from "./views/settings";

type TabId = "home" | "leads" | "work" | "money" | "trust";

interface TabSpec {
  id: TabId;
  label: string;
  icon: string;
  route: string;
  title: string;
  subtitle: string;
  badge?: (state: AppState) => number | null;
}

const TABS: TabSpec[] = [
  { id: "home",  label: "Home",      icon: "▦", route: "#/home",  title: "Overview",         subtitle: "Operating dashboard", badge: (s) => countOverdue(s) || null },
  { id: "leads", label: "Leads",     icon: "◌", route: "#/leads", title: "Leads",            subtitle: "Prospects & follow-ups", badge: (s) => s.leads.length || null },
  { id: "work",  label: "Work",      icon: "✓", route: "#/work",  title: "Tasks & Calendar", subtitle: "Operating cadence", badge: (s) => (s.tasks.filter((t) => t.status !== "done").length + s.events.length) || null },
  { id: "money", label: "Money",     icon: "£", route: "#/money", title: "Money",            subtitle: "Pipeline, pilots, invoices", badge: (s) => (s.deals.length + s.invoices.length) || null },
  { id: "trust", label: "Readiness", icon: "◎", route: "#/trust", title: "Readiness",        subtitle: "Trust & first-pilot gate", badge: (s) => s.readiness.filter((r) => !r.done).length || null },
];

function countOverdue(state: AppState): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let n = 0;
  for (const t of state.tasks) {
    if (t.status === "done") continue;
    const d = new Date(t.due + "T00:00:00");
    if (d.getTime() < today.getTime()) n++;
  }
  for (const l of state.leads) {
    if (["Won - pilot scheduled", "Pilot active", "Pilot complete", "Ongoing support", "Lost / not now"].includes(l.stage)) continue;
    const d = new Date(l.follow_up_date + "T00:00:00");
    if (d.getTime() < today.getTime()) n++;
  }
  return n;
}

function routeForHash(hash: string): { tab: TabId; section: string | null } {
  // Top-level tabs: #/home, #/leads, #/work, #/money, #/trust
  // Sub-routes:    #/work/tasks, #/work/calendar, #/money/pipeline, #/money/pilots, #/money/invoices, #/trust/readiness, #/trust/settings
  const path = (hash || "#/home").replace(/^#\/?/, "");
  const [tab, section] = path.split("/", 2);
  const t = (TABS.find((x) => x.id === tab) ?? TABS[0]!).id;
  return { tab: t, section: section || null };
}

function navigate(path: string): void {
  window.location.hash = "#" + (path.startsWith("/") ? path : "/" + path);
}

function renderShell(): void {
  const state = store.getState();
  const hash = window.location.hash || "#/home";
  const { tab, section } = routeForHash(hash);
  const currentTab = TABS.find((t) => t.id === tab) ?? TABS[0]!;

  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="brand">
          <div class="brand-name">${escapeHtml(state.business.name)}</div>
          <div class="brand-sub">${escapeHtml(section ? currentTab.title + " · " + sectionTitle(section) : currentTab.subtitle)}</div>
        </div>
        ${installButton()}
      </header>
      <main class="content" id="content"></main>
      <nav class="tab-bar" role="navigation" aria-label="Main">
        ${TABS.map((t) => {
          const badge = t.badge?.(state);
          return `
            <button class="tab-item ${t.id === tab ? "active" : ""}" data-tab="${t.id}" aria-label="${escapeHtml(t.label)}">
              <span class="tab-icon">${t.icon}</span>
              <span>${escapeHtml(t.label)}</span>
              ${badge ? `<span class="tab-badge">${badge}</span>` : ""}
            </button>
          `;
        }).join("")}
      </nav>
    </div>
  `;

  app.querySelectorAll<HTMLButtonElement>(".tab-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = btn.dataset.tab as TabId;
      const tabSpec = TABS.find((x) => x.id === t);
      if (tabSpec) navigate(tabSpec.id === "home" ? "/home" : "/" + t);
    });
  });

  // Settings is reachable from any tab; render a small settings button on header.
  app.querySelector<HTMLButtonElement>("[data-act=\"install\"]")?.addEventListener("click", installApp);

  // Render the active view
  const content = app.querySelector<HTMLElement>("#content")!;
  renderRoute(content, tab, section, state);
}

function renderRoute(root: HTMLElement, tab: TabId, section: string | null, state: AppState): void {
  switch (tab) {
    case "home":  renderOverview(root, state); break;
    case "leads": renderLeads(root, state); break;
    case "work":  renderWork(root, section, state); break;
    case "money": renderMoney(root, section, state); break;
    case "trust": renderTrust(root, section, state); break;
  }
}

function renderWork(root: HTMLElement, section: string | null, state: AppState): void {
  // Default to tasks; sub-routes: /work/tasks, /work/calendar
  const s = section ?? "tasks";
  // Sub-nav for Work tab
  root.innerHTML = `
    <div class="filter-chips" style="margin-bottom:14px;">
      <button class="chip ${s === "tasks" ? "active" : ""}" data-sub="tasks">Tasks</button>
      <button class="chip ${s === "calendar" ? "active" : ""}" data-sub="calendar">Calendar</button>
    </div>
    <div id="work-pane"></div>
  `;
  const pane = root.querySelector<HTMLElement>("#work-pane")!;
  if (s === "calendar") renderCalendar(pane, state); else renderTasks(pane, state);
  root.querySelectorAll<HTMLButtonElement>("[data-sub]").forEach((btn) => {
    btn.addEventListener("click", () => navigate("/work/" + btn.dataset.sub));
  });
}

function renderMoney(root: HTMLElement, section: string | null, state: AppState): void {
  const s = section ?? "pipeline";
  root.innerHTML = `
    <div class="filter-chips" style="margin-bottom:14px; overflow-x:auto;">
      <button class="chip ${s === "pipeline" ? "active" : ""}" data-sub="pipeline">Pipeline</button>
      <button class="chip ${s === "pilots" ? "active" : ""}" data-sub="pilots">Pilots</button>
      <button class="chip ${s === "invoices" ? "active" : ""}" data-sub="invoices">Invoices</button>
    </div>
    <div id="money-pane"></div>
  `;
  const pane = root.querySelector<HTMLElement>("#money-pane")!;
  if (s === "pilots") renderPilots(pane, state);
  else if (s === "invoices") renderInvoices(pane, state);
  else renderPipeline(pane, state);
  root.querySelectorAll<HTMLButtonElement>("[data-sub]").forEach((btn) => {
    btn.addEventListener("click", () => navigate("/money/" + btn.dataset.sub));
  });
}

function renderTrust(root: HTMLElement, section: string | null, state: AppState): void {
  const s = section ?? "readiness";
  root.innerHTML = `
    <div class="filter-chips" style="margin-bottom:14px;">
      <button class="chip ${s === "readiness" ? "active" : ""}" data-sub="readiness">Checklist</button>
      <button class="chip ${s === "settings" ? "active" : ""}" data-sub="settings">Settings</button>
    </div>
    <div id="trust-pane"></div>
  `;
  const pane = root.querySelector<HTMLElement>("#trust-pane")!;
  if (s === "settings") renderSettings(pane, state); else renderReadiness(pane, state);
  root.querySelectorAll<HTMLButtonElement>("[data-sub]").forEach((btn) => {
    btn.addEventListener("click", () => navigate("/trust/" + btn.dataset.sub));
  });
}

function sectionTitle(section: string): string {
  return section.charAt(0).toUpperCase() + section.slice(1);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ----- PWA install prompt -----

let deferredInstall: { prompt(): Promise<void> } | null = null;
let installAvailable = false;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e as unknown as { prompt(): Promise<void> };
  installAvailable = true;
  // Re-render to surface the install button
  if (document.querySelector(".app-shell")) renderShell();
});

window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  installAvailable = false;
  if (document.querySelector(".app-shell")) renderShell();
});

function installButton(): string {
  if (!installAvailable || !deferredInstall) return "";
  return `<button class="install-btn" data-act="install" aria-label="Install app">Install</button>`;
}

async function installApp(): Promise<void> {
  if (!deferredInstall) return;
  try {
    await deferredInstall.prompt();
  } catch {
    // ignore
  }
}

// ----- Service worker -----

function registerSW(): void {
  if (!("serviceWorker" in navigator)) return;
  // Use relative path so it works on any base (file://, dev, GH Pages).
  const swUrl = new URL("./sw.js", document.baseURI).toString();
  const doRegister = () => {
    navigator.serviceWorker.register(swUrl, { scope: "./" }).catch((err) => {
      console.warn("SW registration failed:", err);
    });
  };

  if (document.readyState === "loading") {
    window.addEventListener("load", doRegister, { once: true });
  } else {
    doRegister();
  }
}

// ----- Bootstrap -----

async function bootstrap(): Promise<void> {
  await store.init();
  renderShell();
  window.addEventListener("hashchange", renderShell);
  store.subscribe(renderShell);
  registerSW();
}

bootstrap().catch((err) => {
  document.body.innerHTML = `<pre style="color:#fda4a4; padding:24px;">Failed to start: ${String(err)}</pre>`;
  console.error(err);
});
