<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Finance rules (amount parsing, month ranges, balance) live as pure functions in `src/lib/finance.ts`, tested in `src/test/finance.test.ts`. Why: money logic must be testable without the UI.
- Money is stored and computed as integer cents; format only at display. Why: avoids floating-point drift.
- Data access goes through `src/lib/transactions.ts` using the browser Cloud client, relying on RLS keyed by the Lovable Auth user id; components never query tables directly. Why: one place for queries and ownership.
- Period totals are summed in the database (`transaction_totals`), never from the paged list. Why: the list is paged and would undercount.
- Monthly comparisons reuse the authenticated aggregate for full adjacent calendar months; pure helpers in `finance.ts` distinguish missing records from zero and divide changes by the absolute previous value (unless zero). Why: avoid partial totals, invalid division and misleading negative-net comparisons.
- Financial diagnosis uses the same authenticated aggregates and pure finance helpers; every finding carries evidence and limitations, and only the latest explicit user request enables its tool and dispatch. Why: avoid automatic analysis, unsupported claims and stale history authorisation.
- `/` shows the landing page when signed out and the Lumi chat when signed in; the manual ledger lives at `/lancamentos` (guarded by the root session). Both signed-in screens render client-only. Why: private data, localStorage and local dates must not be server-rendered.
- UI copy is Brazilian Portuguese; pass `AUTH_LOCALE` to every Lovable Auth call. Why: hosted pages must match the app language.
- Lumi reads financial data only through the `FinanceSource` interface (`src/lib/lumi/types.ts`); `resolveFinanceSource` in `agent.server.ts` is the single place that picks the source. Why: a future MCP-backed source must drop in without touching tools or UI.
- Lumi tools live in `src/lib/lumi/tools.ts` in MCP tool shape (name, description, JSON Schema input, `run`), with pure calculation helpers tested in `src/test/lumi.test.ts`. Tools return money pre-formatted with `formatMoney` in the account's own currency (never converted), in the view shapes of `src/lib/lumi/views.ts`, which the chat also renders as cards. Why: the model must not do arithmetic, formatting or currency conversion, and MCP tools can be appended later.
- The model is called only in `src/lib/lumi/agent.server.ts` via `@lovable.dev/ai-gateway` (`streamResponse`), reached through `POST /api/chat`, which checks the Lovable Auth session and streams NDJSON `ChatStreamEvent`s. Why: keeps the key server-side and the endpoint closed to anonymous callers.
- Chat UI is composed from AI Elements in `src/components/ai-elements`; chat state is `useLumiChat` (one conversation per user id in localStorage, no database). Why: the user chose a single conversation saved in the browser.
- Lumi uses a request-scoped public-key Cloud client in `src/lib/lumi/supabase-source.server.ts`, authenticated through `authenticateRequest`; never use an admin client or demo fallback. Row queries add the verified owner filter; totals use the SECURITY INVOKER RPC. Why: preserve caller identity and RLS without leaking another user's data.
- Real transactions are BRL and have no account association; bank accounts and balances are unavailable, not invented or mixed with the separate USD demo. Why: the ledger has no currency or bank account columns.
