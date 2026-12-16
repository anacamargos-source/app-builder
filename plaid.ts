
import { createFileRoute } from "@tanstack/react-router";

import { getPlaidSandboxData } from "@/lib/plaid/plaid-sandbox.server";

async function handle(request: Request): Promise<Response> {
  const { lovable } = await import("@/integrations/lovable.server");
  const session = await lovable.auth.getClientSession({ request });

  if (!session) {
    return Response.json(
      { error: "unauthorized" },
      { status: 401 },
    );
  }

  try {
    const data = await getPlaidSandboxData();

    return Response.json(data, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Plaid Sandbox error", error);

    return Response.json(
      { error: "Não foi possível consultar o Plaid Sandbox." },
      { status: 502 },
    );
  }
}

export const Route = createFileRoute("/api/plaid")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
    },
  },
});
