// Generates a synthetic demo seed so the public PWA build never
// exposes real business contact details. The shape matches the
// real seed so users can import a real working dataset later via
// Settings → Import JSON.

import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = resolve(__dirname, "../public/seed.json");

const seed = {
  business: {
    name: "Gordon AI Services (demo)",
    tagline: "Practical AI support for small businesses — demo data only",
    currency: "GBP",
    primary_offer: "Admin & Follow-Up Support — 14-Day Pilot (demo)",
    target_segment: "Demo estate-agent / property-service style profiles. Replace via Settings → Import JSON.",
    pilot_price_target_gbp: 500,
    pilot_discount_floor_gbp: 250,
    ongoing_support_range_gbp_monthly: [300, 750],
  },
  pipeline_stages: [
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
  ],
  deal_statuses: ["active", "won", "lost", "not_now", "paused"],
  invoice_statuses: ["not_applicable", "not_sent", "sent", "part_paid", "paid", "overdue"],
  seed_contacts: [
    {
      id: "demo-beechwood",
      business: "Beechwood Lettings (demo)",
      segment: "Estate agent (demo)",
      area: "Demo town centre",
      website: "",
      phone: "+44 0000 000000",
      email: "demo@example.invalid",
      suitability: "high",
      stage: "Research/enrichment",
      deal_value_gbp: 500,
      invoice_status: "not_applicable",
      next_action: "Synthetic entry — replace with real data via Settings → Import JSON.",
      follow_up_date: "2026-06-24",
      notes: "Demo contact. All names, phone numbers, emails and websites in this build are fictional.",
    },
    {
      id: "demo-castle-road",
      business: "Castle Road Properties (demo)",
      segment: "Estate agent (demo)",
      area: "Demo northside",
      website: "",
      phone: "+44 0000 000001",
      email: "demo@example.invalid",
      suitability: "high",
      stage: "Research/enrichment",
      deal_value_gbp: 500,
      invoice_status: "not_applicable",
      next_action: "Synthetic entry — replace via Settings → Import JSON.",
      follow_up_date: "2026-06-24",
      notes: "Demo contact. No real business or person is referenced.",
    },
    {
      id: "demo-mossbank",
      business: "Mossbank Sales & Lettings (demo)",
      segment: "Estate agent / lettings (demo)",
      area: "Demo county",
      website: "",
      phone: "+44 0000 000002",
      email: "demo@example.invalid",
      suitability: "high",
      stage: "Research/enrichment",
      deal_value_gbp: 500,
      invoice_status: "not_applicable",
      next_action: "Synthetic entry — replace via Settings → Import JSON.",
      follow_up_date: "2026-06-25",
      notes: "Demo contact. No real business or person is referenced.",
    },
    {
      id: "demo-riverside",
      business: "Riverside Homes (demo)",
      segment: "Estate agent (demo)",
      area: "Demo riverside",
      website: "",
      phone: "+44 0000 000003",
      email: "demo@example.invalid",
      suitability: "medium",
      stage: "Lead identified",
      deal_value_gbp: 500,
      invoice_status: "not_applicable",
      next_action: "Synthetic entry — replace via Settings → Import JSON.",
      follow_up_date: "2026-06-25",
      notes: "Demo contact. No real business or person is referenced.",
    },
    {
      id: "demo-greenfield",
      business: "Greenfield Mortgages (demo)",
      segment: "Mortgage / property-services (demo)",
      area: "Demo eastside",
      website: "",
      phone: "+44 0000 000004",
      email: "demo@example.invalid",
      suitability: "medium",
      stage: "Lead identified",
      deal_value_gbp: 500,
      invoice_status: "not_applicable",
      next_action: "Synthetic entry — replace via Settings → Import JSON.",
      follow_up_date: "2026-06-26",
      notes: "Demo contact. No real business or person is referenced.",
    },
  ],
  sample_tasks: [
    { id: "task-policy", title: "Demo: draft a one-page data handling note", owner: "Demo / You", status: "todo", priority: "high", due: "2026-06-23" },
    { id: "task-scripts", title: "Demo: patch phone and email scripts with trust-first framing", owner: "Demo / You", status: "todo", priority: "high", due: "2026-06-23" },
    { id: "task-import", title: "Import real working data via Settings → Import JSON", owner: "You", status: "todo", priority: "high", due: "2026-06-24" },
    { id: "task-five", title: "Demo: prepare first 5 outreach candidates for approval", owner: "Demo / You", status: "todo", priority: "high", due: "2026-06-25" },
    { id: "task-payment", title: "Demo: finalise bank-transfer invoice template", owner: "Demo / You", status: "todo", priority: "medium", due: "2026-06-26" },
  ],
  sample_calendar_events: [
    { id: "cal-review", title: "Demo: review trust-strategy notes", date: "2026-06-23", type: "internal" },
    { id: "cal-five", title: "Demo: approve/reject first 5 outreach candidates", date: "2026-06-25", type: "decision" },
    { id: "cal-ready", title: "Demo: founder sales readiness check", date: "2026-06-27", type: "internal" },
  ],
  sample_deals: [
    {
      id: "deal-demo-001",
      business: "First pilot placeholder (demo)",
      stage: "Lead identified",
      deal_value_gbp: 500,
      probability: 20,
      invoice_status: "not_sent",
      close_target: "2026-07-05",
      notes: "Synthetic placeholder. Replace via Settings → Import JSON with your real working seed.",
    },
  ],
  _demo_notice: "This seed is fully synthetic. All businesses, phone numbers and emails are fictional. Use Settings → Import JSON to load the working dataset.",
};

writeFileSync(out, JSON.stringify(seed, null, 2));
console.log("Wrote demo seed:", out, "(", JSON.stringify(seed).length, "bytes )");
