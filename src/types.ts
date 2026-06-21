// Gordon AI Services dashboard — core domain types.
// All persisted data is also represented as plain JSON; these types
// describe the *schema* the store expects and renders.

export type Suitability = "high" | "medium" | "low";
export type ApprovalStatus = "draft" | "prepared" | "approved" | "sent" | "rejected";

export interface Lead {
  id: string;
  business: string;
  segment: string;
  area: string;
  contact_name: string;
  phone: string;
  email: string;
  website: string;
  suitability: Suitability;
  source: string;
  notes: string;
  next_action: string;
  follow_up_date: string; // ISO yyyy-mm-dd
  stage: string; // pipeline stage name
  deal_value_gbp: number;
  invoice_status: InvoiceStatus;
  approval_status: ApprovalStatus;
  created_at: string;
}

export interface Deal {
  id: string;
  business: string;
  lead_id: string | null;
  stage: string;
  deal_value_gbp: number;
  probability: number; // 0-100
  invoice_status: InvoiceStatus;
  close_target: string; // ISO date
  notes: string;
}

export interface Pilot {
  id: string;
  deal_id: string | null;
  business: string;
  workflow: string;
  start_date: string;
  end_date: string;
  price_gbp: number;
  invoice_status: InvoiceStatus;
  data_scope: string;
  human_approval_guardrail: boolean;
  deliverables: string[]; // checklist strings
  improvement_report_status: "not_started" | "in_progress" | "drafted" | "delivered";
  notes: string;
}

export type TaskStatus = "todo" | "in_progress" | "done" | "blocked";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface Task {
  id: string;
  title: string;
  owner: string;
  status: TaskStatus;
  priority: TaskPriority;
  due: string; // ISO date
  linked_lead_id: string | null;
  linked_deal_id: string | null;
  notes: string;
}

export type CalendarType = "follow_up" | "discovery" | "decision" | "internal" | "deadline" | "invoice";

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // ISO date
  type: CalendarType;
  linked_id: string | null;
  notes: string;
}

export type InvoiceStatus =
  | "not_applicable"
  | "not_sent"
  | "sent"
  | "part_paid"
  | "paid"
  | "overdue";

export interface Invoice {
  id: string;
  invoice_number: string;
  business: string;
  amount_gbp: number;
  status: InvoiceStatus;
  date_sent: string; // ISO date or ""
  due_date: string; // ISO date
  paid_date: string; // ISO date or ""
  notes: string;
  linked_deal_id: string | null;
}

export interface ReadinessItem {
  id: string;
  label: string;
  description: string;
  done: boolean;
}

export interface BusinessIdentity {
  name: string;
  tagline: string;
  currency: string;
  primary_offer: string;
  target_segment: string;
  pilot_price_target_gbp: number;
  pilot_discount_floor_gbp: number;
  ongoing_support_range_gbp_monthly: [number, number];
}

export interface PipelineStage {
  name: string;
}

export interface AppState {
  business: BusinessIdentity;
  pipeline_stages: string[];
  deal_statuses: string[];
  invoice_statuses: InvoiceStatus[];
  leads: Lead[];
  deals: Deal[];
  pilots: Pilot[];
  tasks: Task[];
  events: CalendarEvent[];
  invoices: Invoice[];
  readiness: ReadinessItem[];
  guardrails_acknowledged: boolean;
  guardrail_acknowledged_at: string | null;
}

export const PIPELINE_STAGE_COLUMNS: string[] = [
  "Lead identified",
  "Research/enrichment",
  "Approved for outreach",
  "Contacted",
  "Discovery booked",
  "Proposal sent",
  "Won - pilot scheduled",
  "Pilot active",
  "Pilot complete",
  "Ongoing support",
  "Lost / not now",
];
