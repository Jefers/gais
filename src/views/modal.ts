// Tiny modal helper. No framework — just open / close / dismiss on backdrop.

export interface ModalHandle {
  close(): void;
}

export function openModal(opts: { title: string; bodyHtml: string; footerHtml?: string; onMount?: (root: HTMLElement) => void; size?: "md" | "lg" }): ModalHandle {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const modal = document.createElement("div");
  modal.className = "modal";
  if (opts.size === "lg") modal.style.maxWidth = "820px";
  backdrop.appendChild(modal);

  modal.innerHTML = `
    <div class="modal-header">
      <h3></h3>
      <button class="close-btn" aria-label="Close">×</button>
    </div>
    <div class="modal-body"></div>
    ${opts.footerHtml ? '<div class="modal-footer"></div>' : ""}
  `;

  const titleEl = modal.querySelector("h3") as HTMLElement;
  titleEl.textContent = opts.title;
  const bodyEl = modal.querySelector(".modal-body") as HTMLElement;
  bodyEl.innerHTML = opts.bodyHtml;
  if (opts.footerHtml) {
    const footer = modal.querySelector(".modal-footer") as HTMLElement;
    footer.innerHTML = opts.footerHtml;
  }

  const closeBtn = modal.querySelector(".close-btn") as HTMLButtonElement;
  const close = () => backdrop.remove();
  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", function onEsc(e) {
    if (e.key === "Escape") {
      close();
      document.removeEventListener("keydown", onEsc);
    }
  });

  document.body.appendChild(backdrop);
  if (opts.onMount) opts.onMount(bodyEl);

  // Focus first input if present
  setTimeout(() => {
    const firstInput = modal.querySelector<HTMLInputElement>("input, textarea, select");
    firstInput?.focus();
  }, 30);

  return { close };
}

export function confirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const handle = openModal({
      title: "Confirm",
      bodyHtml: `<p class="muted" style="margin:0">${message}</p>`,
      footerHtml: `
        <button class="btn subtle" data-act="cancel">Cancel</button>
        <button class="btn danger" data-act="ok">Confirm</button>
      `,
      onMount: (root) => {
        const cancel = root.parentElement?.querySelector('[data-act="cancel"]') as HTMLButtonElement | null;
        const ok = root.parentElement?.querySelector('[data-act="ok"]') as HTMLButtonElement | null;
        cancel?.addEventListener("click", () => { handle.close(); resolve(false); });
        ok?.addEventListener("click", () => { handle.close(); resolve(true); });
      },
    });
  });
}
