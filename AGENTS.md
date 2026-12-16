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
- `/` shows the landing page when signed out and the dashboard when signed in; the dashboard renders client-only. Why: private data and local dates must not be server-rendered.
- UI copy is Brazilian Portuguese; pass `AUTH_LOCALE` to every Lovable Auth call. Why: hosted pages must match the app language.
