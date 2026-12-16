import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import { Landing } from "@/components/finance/Landing";
import { LumiChat } from "@/components/lumi/LumiChat";
import { lovable } from "@/integrations/lovable-client";

type HomeSearch = { error?: string; error_description?: string };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const error = search["error"];
    const description = search["error_description"];
    return {
      ...(typeof error === "string" && error ? { error } : {}),
      ...(typeof description === "string" && description ? { error_description: description } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Lumi — sua assistente financeira" },
      {
        name: "description",
        content:
          "Converse com a Lumi sobre contas, saldos e gastos e receba respostas claras em português, com tabelas e resumos.",
      },
      { property: "og:title", content: "Lumi — sua assistente financeira" },
      {
        property: "og:description",
        content: "Converse com a Lumi sobre contas, saldos e gastos e receba respostas claras em português.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data: session } = lovable.auth.useSession();
  const search = Route.useSearch();

  if (!session) {
    return (
      <Landing
        hasError={!!search.error}
        {...(search.error_description ? { errorDescription: search.error_description } : {})}
      />
    );
  }

  const { id, name, email, image } = session.user;
  const user = {
    id,
    ...(name ? { name } : {}),
    ...(email ? { email } : {}),
    ...(image ? { image } : {}),
  };

  return (
    <ClientOnly fallback={<div className="min-h-screen" />}>
      <LumiChat key={id} user={user} />
    </ClientOnly>
  );
}
