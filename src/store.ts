// State store: single in-memory snapshot, persisted to localStorage,
// rebuilt from seed on first load or via "Reset to seed".
//
// The store is intentionally tiny — no framework. Subscribers are notified
// after every write so views can re-render.

import type {
  AppState,
  Deal,
  Invoice,
  Lead,
  Pilot,
  ReadinessItem,
  Task,
  CalendarEvent,
  InvoiceStatus,
  TaskStatus,
  TaskPriority,
  Suitability,
  ApprovalStatus,
  CalendarType,
} from "./types";
import { todayIso, uid } from "./utils";

const STORAGE_KEY = "gordon-ai-services-dashboard.v1";
const STATE_VERSION = 1;

type Listener = (state: AppState) => void;

interface SeedShape {
  business: AppState["business"];
  pipeline_stages: string[];
  deal_statuses: string[];
  invoice_statuses: InvoiceStatus[];
  seed_contacts: Array<{
    id: string;
    business: string;
    segment: string;
    area: string;
    website: string;
    phone: string;
    email: string;
    suitability: Suitability;
    stage: string;
    deal_value_gbp: number;
    invoice_status: InvoiceStatus;
    next_action: string;
    follow_up_date: string;
    notes: string;
  }>;
  sample_tasks: Array<{ id: string; title: string; owner: string; status: TaskStatus; priority: TaskPriority; due: string }>;
  sample_calendar_events: Array<{ id: string; title: string; date: string; type: CalendarType }>;
  sample_deals: Array<{ id: string; business: string; stage: string; deal_value_gbp: number; probability: number; invoice_status: InvoiceStatus; close_target: string; notes: string }>;
}

function defaultReadiness(): ReadinessItem[] {
  return [
    { id: "r-data-note", label: "Data handling note drafted", description: "One-pager explaining where data lives and what happens after the pilot.", done: false },
    { id: "r-phone-script", label: "Phone script patched (trust-first framing)", description: "AI mentioned only when asked. Lead with admin/follow-up problem.", done: false },
    { id: "r-email-template", label: "Email template patched", description: "Trust-first opener, 20-minute discovery ask, no revenue guarantee.", done: false },
    { id: "r-one-page-offer", label: "One-page offer finalised", description: "14-day pilot scope, pricing, and what this is not.", done: true },
    { id: "r-first-five-approved", label: "First 5 prospects approved for outreach prep", description: "Jeff approves the candidates before any draft leaves the building.", done: false },
    { id: "r-invoice-template", label: "Bank-transfer invoice template ready", description: "Plain invoice format, scope, payment terms.", done: false },
    { id: "r-payment-route", label: "Payment route confirmed", description: "Bank details / receiving account finalised (no external accounts created without approval).", done: false },
    { id: "r-no-unsupervised", label: "No unsupervised customer contact", description: "Every draft approved by Jeff or delegated human before it leaves.", done: true },
  ];
}

export function buildStateFromSeed(seed: SeedShape): AppState {
  const today = todayIso();
  const leads: Lead[] = seed.seed_contacts.map((c) => ({
    id: c.id,
    business: c.business,
    segment: c.segment,
    area: c.area,
    contact_name: "",
    phone: c.phone,
    email: c.email,
    website: c.website,
    suitability: c.suitability,
    source: "Top20 verification batch01",
    notes: c.notes,
    next_action: c.next_action,
    follow_up_date: c.follow_up_date,
    stage: c.stage,
    deal_value_gbp: c.deal_value_gbp,
    invoice_status: c.invoice_status,
    approval_status: "prepared",
    created_at: today,
  }));

  const tasks: Task[] = seed.sample_tasks.map((t) => ({
    id: t.id,
    title: t.title,
    owner: t.owner,
    status: t.status,
    priority: t.priority,
    due: t.due,
    linked_lead_id: null,
    linked_deal_id: null,
    notes: "",
  }));

  const events: CalendarEvent[] = seed.sample_calendar_events.map((e) => ({
    id: e.id,
    title: e.title,
    date: e.date,
    type: e.type,
    linked_id: null,
    notes: "",
  }));

  const deals: Deal[] = seed.sample_deals.map((d) => ({
    id: d.id,
    business: d.business,
    lead_id: null,
    stage: d.stage,
    deal_value_gbp: d.deal_value_gbp,
    probability: d.probability,
    invoice_status: d.invoice_status,
    close_target: d.close_target,
    notes: d.notes,
  }));

  return {
    business: seed.business,
    pipeline_stages: seed.pipeline_stages,
    deal_statuses: seed.deal_statuses,
    invoice_statuses: seed.invoice_statuses,
    leads,
    deals,
    pilots: [],
    tasks,
    events,
    invoices: [],
    readiness: defaultReadiness(),
    guardrails_acknowledged: false,
    guardrail_acknowledged_at: null,
  };
}

function migrate(raw: unknown): AppState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as { version?: number; state?: AppState };
  if (obj.version !== STATE_VERSION || !obj.state) return null;
  return obj.state;
}

interface StoredShape {
  version: number;
  state: AppState;
}

class Store {
  private state: AppState | null = null;
  private listeners = new Set<Listener>();

  async init(): Promise<void> {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        const migrated = migrate(parsed);
        if (migrated) {
          this.state = migrated;
          return;
        }
      } catch {
        // fall through to seed load
      }
    }
    const seed = await this.loadSeed();
    const state = buildStateFromSeed(seed);
    this.state = state;
    this.persist();
  }

  private async loadSeed(): Promise<SeedShape> {
    // import.meta.env.BASE_URL respects the configured Vite base (e.g. "/gais/")
    // so the SW + main app both fetch from the same scoped path.
    const seedUrl = (import.meta.env.BASE_URL || "/") + "seed.json";
    const res = await fetch(seedUrl);
    if (!res.ok) throw new Error("Failed to load " + seedUrl + " (" + res.status + ")");
    return (await res.json()) as SeedShape;
  }

  getState(): AppState {
    if (!this.state) throw new Error("Store not initialised");
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    if (!this.state) return;
    for (const l of this.listeners) l(this.state);
  }

  private persist(): void {
    if (!this.state) return;
    const payload: StoredShape = { version: STATE_VERSION, state: this.state };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  private commit(next: AppState): void {
    this.state = next;
    this.persist();
    this.notify();
  }

  // --- Mutations ---

  replaceState(next: AppState): void {
    this.commit(next);
  }

  async resetToSeed(): Promise<void> {
    const seed = await this.loadSeed();
    this.commit(buildStateFromSeed(seed));
  }

  // Leads
  addLead(input: Omit<Lead, "id" | "created_at">): Lead {
    const lead: Lead = { ...input, id: uid("lead"), created_at: todayIso() };
    const next = { ...this.getState(), leads: [lead, ...this.getState().leads] };
    this.commit(next);
    return lead;
  }

  updateLead(id: string, patch: Partial<Lead>): void {
    const next = {
      ...this.getState(),
      leads: this.getState().leads.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    };
    this.commit(next);
  }

  deleteLead(id: string): void {
    const next = {
      ...this.getState(),
      leads: this.getState().leads.filter((l) => l.id !== id),
    };
    this.commit(next);
  }

  // Deals
  addDeal(input: Omit<Deal, "id">): Deal {
    const deal: Deal = { ...input, id: uid("deal") };
    const next = { ...this.getState(), deals: [deal, ...this.getState().deals] };
    this.commit(next);
    return deal;
  }

  updateDeal(id: string, patch: Partial<Deal>): void {
    const next = {
      ...this.getState(),
      deals: this.getState().deals.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    };
    this.commit(next);
  }

  moveDealToStage(id: string, stage: string): void {
    this.updateDeal(id, { stage });
  }

  deleteDeal(id: string): void {
    const next = { ...this.getState(), deals: this.getState().deals.filter((d) => d.id !== id) };
    this.commit(next);
  }

  // Pilots
  addPilot(input: Omit<Pilot, "id">): Pilot {
    const pilot: Pilot = { ...input, id: uid("pilot") };
    const next = { ...this.getState(), pilots: [pilot, ...this.getState().pilots] };
    this.commit(next);
    return pilot;
  }

  updatePilot(id: string, patch: Partial<Pilot>): void {
    const next = {
      ...this.getState(),
      pilots: this.getState().pilots.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    };
    this.commit(next);
  }

  deletePilot(id: string): void {
    const next = { ...this.getState(), pilots: this.getState().pilots.filter((p) => p.id !== id) };
    this.commit(next);
  }

  // Tasks
  addTask(input: Omit<Task, "id">): Task {
    const task: Task = { ...input, id: uid("task") };
    const next = { ...this.getState(), tasks: [task, ...this.getState().tasks] };
    this.commit(next);
    return task;
  }

  updateTask(id: string, patch: Partial<Task>): void {
    const next = {
      ...this.getState(),
      tasks: this.getState().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    };
    this.commit(next);
  }

  deleteTask(id: string): void {
    const next = { ...this.getState(), tasks: this.getState().tasks.filter((t) => t.id !== id) };
    this.commit(next);
  }

  // Calendar
  addEvent(input: Omit<CalendarEvent, "id">): CalendarEvent {
    const event: CalendarEvent = { ...input, id: uid("cal") };
    const next = { ...this.getState(), events: [...this.getState().events, event] };
    this.commit(next);
    return event;
  }

  updateEvent(id: string, patch: Partial<CalendarEvent>): void {
    const next = {
      ...this.getState(),
      events: this.getState().events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    };
    this.commit(next);
  }

  deleteEvent(id: string): void {
    const next = { ...this.getState(), events: this.getState().events.filter((e) => e.id !== id) };
    this.commit(next);
  }

  // Invoices
  addInvoice(input: Omit<Invoice, "id">): Invoice {
    const invoice: Invoice = { ...input, id: uid("inv") };
    const next = { ...this.getState(), invoices: [invoice, ...this.getState().invoices] };
    this.commit(next);
    return invoice;
  }

  updateInvoice(id: string, patch: Partial<Invoice>): void {
    const next = {
      ...this.getState(),
      invoices: this.getState().invoices.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    };
    this.commit(next);
  }

  deleteInvoice(id: string): void {
    const next = { ...this.getState(), invoices: this.getState().invoices.filter((i) => i.id !== id) };
    this.commit(next);
  }

  // Readiness
  toggleReadiness(id: string): void {
    const next = {
      ...this.getState(),
      readiness: this.getState().readiness.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
    };
    this.commit(next);
  }

  addReadinessItem(label: string, description: string): void {
    const item: ReadinessItem = { id: uid("r"), label, description, done: false };
    const next = { ...this.getState(), readiness: [...this.getState().readiness, item] };
    this.commit(next);
  }

  deleteReadinessItem(id: string): void {
    const next = { ...this.getState(), readiness: this.getState().readiness.filter((r) => r.id !== id) };
    this.commit(next);
  }

  // Guardrail ack
  acknowledgeGuardrails(): void {
    const next = {
      ...this.getState(),
      guardrails_acknowledged: true,
      guardrail_acknowledged_at: new Date().toISOString(),
    };
    this.commit(next);
  }

  // Approval status on leads
  setLeadApproval(id: string, status: ApprovalStatus): void {
    this.updateLead(id, { approval_status: status });
  }
}

export const store = new Store();
