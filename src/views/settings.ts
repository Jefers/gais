import type { AppState } from "../types";
import { store } from "../store";
import { escapeHtml, escapeAttr, downloadJson, readJsonFile } from "../utils";
import { openModal, confirmDialog } from "./modal";

export function renderSettings(root: HTMLElement, state: AppState): void {
  const storageKey = "gordon-ai-services-dashboard.v1";
  const storedBytes = (() => {
    try { return new Blob([localStorage.getItem(storageKey) ?? ""]).size; }
    catch { return 0; }
  })();

  root.innerHTML = `
    <section class="card">
      <div class="card-header"><div><div class="sub">Identity</div><h3>Business</h3></div></div>
      <form id="biz-form">
        <div class="form-row"><label>Name</label><input type="text" id="biz-name" value="${escapeAttr(state.business.name)}" /></div>
        <div class="form-row"><label>Tagline</label><input type="text" id="biz-tag" value="${escapeAttr(state.business.tagline)}" /></div>
        <div class="form-row"><label>Primary offer</label><input type="text" id="biz-offer" value="${escapeAttr(state.business.primary_offer)}" /></div>
        <div class="form-row"><label>Target segment</label><input type="text" id="biz-segment" value="${escapeAttr(state.business.target_segment)}" /></div>
        <div class="form-grid">
          <div class="form-row"><label>Pilot target £</label><input type="number" id="biz-price" min="0" step="25" value="${state.business.pilot_price_target_gbp}" inputmode="numeric" /></div>
          <div class="form-row"><label>Discount floor £</label><input type="number" id="biz-floor" min="0" step="25" value="${state.business.pilot_discount_floor_gbp}" inputmode="numeric" /></div>
          <div class="form-row"><label>Ongoing min £/mo</label><input type="number" id="biz-min" min="0" step="25" value="${state.business.ongoing_support_range_gbp_monthly[0]}" inputmode="numeric" /></div>
          <div class="form-row"><label>Ongoing max £/mo</label><input type="number" id="biz-max" min="0" step="25" value="${state.business.ongoing_support_range_gbp_monthly[1]}" inputmode="numeric" /></div>
        </div>
        <button type="submit" class="btn primary block" style="margin-top:8px;">Save identity</button>
      </form>
    </section>

    <section class="card">
      <div class="card-header"><div><div class="sub">Storage</div><h3>Local data</h3></div></div>
      <p class="muted" style="font-size:var(--fs-xs); line-height:1.5;">
        Everything stored in browser <span class="kbd">localStorage</span> under <span class="kbd">${escapeHtml(storageKey)}</span>.
        Footprint: <span class="tabular">${storedBytes.toLocaleString("en-GB")}</span> bytes.
      </p>
      <p class="muted" style="font-size:var(--fs-xs); line-height:1.5;">
        No backend. No external accounts. Clear site data → resets to seed.
      </p>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button class="btn primary" data-act="export">Export JSON</button>
        <label class="btn" style="cursor:pointer; text-align:center;">
          Import JSON
          <input type="file" id="import-file" accept="application/json,.json" style="display:none;" />
        </label>
        <button class="btn danger" data-act="reset">Reset to seed</button>
      </div>
    </section>

    <section class="card">
      <div class="card-header"><div><div class="sub">About</div><h3>Gordon AI Services — Demo PWA</h3></div></div>
      <ul class="muted" style="font-size:var(--fs-xs); line-height:1.6; padding-left:18px; margin:0;">
        <li>Currency: £ GBP everywhere. No other currencies.</li>
        <li>Outreach: nothing is sent automatically. "Approved" reflects your manual sign-off.</li>
        <li>Privacy: no customer data leaves the dashboard. No third-party trackers.</li>
        <li>Demo build: this is the public PWA. All seed data is synthetic. Import your real working dataset via JSON.</li>
      </ul>
    </section>
  `;

  root.querySelector<HTMLFormElement>("#biz-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const next: AppState = {
      ...store.getState(),
      business: {
        ...store.getState().business,
        name: (form.querySelector("#biz-name") as HTMLInputElement).value.trim() || "Gordon AI Services",
        tagline: (form.querySelector("#biz-tag") as HTMLInputElement).value,
        primary_offer: (form.querySelector("#biz-offer") as HTMLInputElement).value,
        target_segment: (form.querySelector("#biz-segment") as HTMLInputElement).value,
        pilot_price_target_gbp: Number((form.querySelector("#biz-price") as HTMLInputElement).value) || 0,
        pilot_discount_floor_gbp: Number((form.querySelector("#biz-floor") as HTMLInputElement).value) || 0,
        ongoing_support_range_gbp_monthly: [
          Number((form.querySelector("#biz-min") as HTMLInputElement).value) || 0,
          Number((form.querySelector("#biz-max") as HTMLInputElement).value) || 0,
        ],
      },
    };
    store.replaceState(next);
    showToast("Identity saved.");
  });

  root.querySelector<HTMLButtonElement>('[data-act="export"]')?.addEventListener("click", () => {
    const filename = "gordon-ai-services-" + new Date().toISOString().slice(0, 10) + ".json";
    downloadJson(filename, { version: 1, state: store.getState() });
    showToast("Exported.");
  });

  const importInput = root.querySelector<HTMLInputElement>("#import-file");
  importInput?.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const parsed = await readJsonFile(file);
      const obj = parsed as { version?: number; state?: AppState };
      if (!obj?.state || typeof obj.state !== "object") throw new Error("Invalid file shape");
      const ok = await confirmDialog("Replace current data with the imported file?");
      if (!ok) return;
      store.replaceState(obj.state);
      showToast("Imported. Reloading…");
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      openModal({
        title: "Import failed",
        bodyHtml: `<p class="muted">${escapeHtml(String(err))}</p><p class="muted" style="font-size:var(--fs-xs); margin-top:8px;">Expected: <span class="kbd">{ "version": 1, "state": {…} }</span></p>`,
        footerHtml: `<button class="btn primary" data-act="ok">OK</button>`,
        onMount: (rootEl) => {
          const footer = rootEl.parentElement?.querySelector(".modal-footer");
          footer?.querySelector<HTMLButtonElement>('[data-act="ok"]')?.addEventListener("click", () => {
            (footer.closest(".modal-backdrop") as HTMLElement)?.remove();
          });
        },
      });
    }
  });

  root.querySelector<HTMLButtonElement>('[data-act="reset"]')?.addEventListener("click", async () => {
    const ok = await confirmDialog("Reset to seed? Wipes all leads, deals, pilots, tasks, events and invoices.");
    if (!ok) return;
    await store.resetToSeed();
    showToast("Reset to seed.");
  });
}

function showToast(message: string): void {
  const existing = document.querySelector(".toast");
  if (existing) existing.remove();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2400);
}
