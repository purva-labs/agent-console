export type ToolBuilderTemplate = {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  prompt: string;
};

export const TOOL_BUILDER_TEMPLATES: ToolBuilderTemplate[] = [
  {
    id: "price-tracker",
    title: "Price Tracker",
    summary: "Track products, retain price history, and flag target-price matches.",
    tags: ["Mongo", "Frontend", "Alerts"],
    prompt: `Build a production-ready price tracking tool.

Requirements:
- Create a polished dark-themed UI for managing tracked products.
- Let users save a product name, URL, target price, currency, category, and notes.
- Show current, lowest, highest, and target prices, plus the latest change and check time.
- Persist products, price history, and alert state in MongoDB using MONGO_URI and MONGO_DB_NAME.
- Support manual price checks, target updates, history views, and triggered-target status.
- Avoid duplicate alerts unless availability or price state changes again.
- Include tests for creation, persistence, history, and the main tracking workflow.
- Keep it lightweight and Docker-friendly, with GET /status returning {"status":"ok"}.`
  },
  {
    id: "movie-alerts",
    title: "Movie Alerts",
    summary: "Monitor live listings and notify users when a matching show appears.",
    tags: ["Cron", "Backend", "Live data"],
    prompt: `Build a production-ready movie availability alert tool.

Requirements:
- Create a dark UI for alert rules covering city, movie, language, format, theatre, and date range.
- Poll an explicitly configured, permitted listing source on a configurable schedule.
- Alert only when a newly available matching show appears after a successful comparison run.
- Persist rules, polling runs, matches, and sent-alert history in MongoDB using MONGO_URI and MONGO_DB_NAME.
- Provide rule management, manual runs, latest matches, and run-history APIs.
- Prevent duplicate alerts for the same unchanged show.
- Include tests for rules, scheduling, persistence, and deduplication.
- Keep it Docker-friendly, with GET /status returning {"status":"ok"}.`
  },
  {
    id: "lead-dashboard",
    title: "Lead Dashboard",
    summary: "Capture leads, manage qualification, and inspect pipeline activity.",
    tags: ["Frontend", "Backend", "Mongo"],
    prompt: `Build a production-ready lead management dashboard.

Requirements:
- Create a polished dark UI with lead capture, list, detail, summary, and pipeline views.
- Store name, company, contact fields, source, status, owner, notes, and priority.
- Persist leads and activity history in MongoDB using MONGO_URI and MONGO_DB_NAME.
- Support create, update, assign, qualify, archive, search, and filtering workflows.
- Record activity whenever a lead is created, updated, reassigned, or qualified.
- Add tests for creation, updates, persistence, and activity tracking.
- Keep it practical and Docker-friendly, with GET /status returning {"status":"ok"}.`
  },
  {
    id: "content-planner",
    title: "Content Planner",
    summary: "Plan campaigns, manage drafts, and schedule recurring work.",
    tags: ["Cron", "Mongo", "Workflow"],
    prompt: `Build a production-ready content planning and scheduling tool.

Requirements:
- Create a dark UI with calendar and list views for campaigns and content items.
- Track channel, target date, owner, status, notes, and campaign progress.
- Persist campaigns, drafts, schedules, and activity history in MongoDB using MONGO_URI and MONGO_DB_NAME.
- Support recurring schedules and clear idea, draft, review, scheduled, published, and archived states.
- Provide APIs for campaign creation, drafts, status updates, rescheduling, and upcoming content.
- Include tests for campaigns, persistence, schedules, and state transitions.
- Keep it Docker-friendly, with GET /status returning {"status":"ok"}.`
  }
];
