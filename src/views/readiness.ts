import type { AppState } from "../types";
import { store } from "../store";
import { escapeHtml, escapeAttr } from "../utils";
import { openModal } from "./modal";

export function renderReadiness(root: HTMLElement, state: AppState): void {
  const items = state.readiness;
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  root.innerHTML = `
    <div style="display:flex; align-items:center; gap:12px; margin-bottom:14px;">
      <div class="progress-track" style="flex:1;"><div class="progress-fill" style="width: ${pct}%"></div></div>
      <div class="tabular" style="font-size:var(--fs-sm); color:var(--text-muted); min-width:80px; text-align:right;">${done}/${total} · ${pct}%</div>
    </div>

    <button class="btn primary block" data-act="add-item" style="margin-bottom:14px;">+ Add item</button>

    <div style="background:var(--panel); border:1px solid var(--panel-border); border-radius:var(--r-lg); overflow:hidden; margin-bottom:14px;">
      ${items.map((r) => `
        <div class="checklist-item ${r.done ? "done" : ""}" data-toggle-r="${escapeAttr(r.id)}">
          <span class="checkbox">${r.done ? "✓" : ""}</span>
          <div class="item-body">
            <div class="item-label">${escapeHtml(r.label)}</div>
            <div class="item-desc">${escapeHtml(r.description)}</div>
          </div>
          <button class="item-delete" data-act="delete-r" title="Delete">×</button>
        </div>
      `).join("")}
    </div>

    <p class="muted" style="font-size:var(--fs-xs); line-height:1.5;">No outreach, no spend, no publishing — internal readiness only.</p>

    <section class="card" style="margin-top:14px;">
      <div class="card-header"><div><div class="sub">Operating rules</div><h3>Hard guardrails</h3></div></div>
      <ul style="list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:8px;">
        ${[
          "No outreach or external contact without Jeff's explicit approval — email, SMS, phone calls, social DMs, web forms.",
          "No external accounts, paid services, domain purchases, or payment tooling setup without approval.",
          "No claims of guaranteed revenue, or unsupervised legal / financial / medical advice.",
          "Agent drafts only — humans approve everything that goes to a customer.",
          "Pilot data belongs to the customer business; delete or hand back after the pilot unless otherwise agreed.",
        ].map((g) => `
          <li style="display:flex; gap:8px; padding:10px; background:var(--bg-elev); border:1px solid var(--panel-border); border-radius:var(--r-sm);">
            <span style="color:var(--warn); font-size:13px; flex-shrink:0;">⛔</span>
            <span class="muted" style="font-size:var(--fs-xs); line-height:1.5;">${escapeHtml(g)}</span>
          </li>
        `).join("")}
      </ul>
    </section>
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-item"]')?.addEventListener("click", () => {
    openModal({
      title: "Add readiness item",
      bodyHtml: `
        <div class="form-row"><label>Label *</label><input type="text" id="r-label" placeholder="e.g. Patch phone script" /></div>
        <div class="form-row"><label>Description</label><textarea id="r-desc" rows="2" placeholder="Why this matters / what done looks like."></textarea></div>
      `,
      footerHtml: `
        <button class="btn subtle" data-act="cancel">Cancel</button>
        <button class="btn primary" data-act="save">Add</button>
      `,
      onMount: (rootEl) => {
        const footer = rootEl.parentElement?.querySelector(".modal-footer");
        const cancel = footer?.querySelector<HTMLButtonElement>('[data-act="cancel"]');
        const save = footer?.querySelector<HTMLButtonElement>('[data-act="save"]');
        cancel?.addEventListener("click", () => (cancel.closest(".modal-backdrop") as HTMLElement)?.remove());
        save?.addEventListener("click", () => {
          const label = (rootEl.querySelector("#r-label") as HTMLInputElement).value.trim();
          const description = (rootEl.querySelector("#r-desc") as HTMLTextAreaElement).value.trim();
          if (!label) { (rootEl.querySelector("#r-label") as HTMLInputElement).focus(); return; }
          store.addReadinessItem(label, description);
          (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
        });
      },
    });
  });

  root.querySelectorAll<HTMLElement>("[data-toggle-r]").forEach((el) => {
    el.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-act="delete-r"]')) return;
      const id = el.dataset.toggleR;
      if (id) store.toggleReadiness(id);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-act="delete-r"]').forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const row = btn.closest("[data-toggle-r]");
      const id = row?.getAttribute("data-toggle-r");
      if (id) store.deleteReadinessItem(id);
    });
  });
}
