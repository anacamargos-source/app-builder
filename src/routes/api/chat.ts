import { createFileRoute } from "@tanstack/react-router";

import { chatRequestSchema } from "@/lib/lumi/chat-protocol";

async function handle(request: Request): Promise<Response> {
  const { lovable } = await import("@/integrations/lovable.server");
  const session = await lovable.auth.getClientSession({ request });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (parsed.data.messages.at(-1)?.role !== "user") {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const { runLumi } = await import("@/lib/lumi/agent.server");
  const encoder = new TextEncoder();
  const events = runLumi(session.user.id, parsed.data, request.signal);
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

export const Route = createFileRoute("/api/chat")({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
