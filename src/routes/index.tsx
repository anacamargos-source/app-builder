import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import { Dashboard } from "@/components/finance/Dashboard";
import { Landing } from "@/components/finance/Landing";
import { lovable } from "@/integrations/lovable-client";
import { isValidMonth, monthOf } from "@/lib/finance";

type HomeSearch = { mes?: string; error?: string; error_description?: string };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const mes = search["mes"];
    const error = search["error"];
    const description = search["error_description"];
    return {
      ...(isValidMonth(mes) ? { mes } : {}),
      ...(typeof error === "string" && error ? { error } : {}),
      ...(typeof description === "string" && description ? { error_description: description } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Caderneta — suas finanças pessoais em dia" },
      {
        name: "description",
        content:
          "Anote gastos e ganhos em segundos e acompanhe o saldo do mês. Um caderno de finanças simples, só seu.",
      },
      { property: "og:title", content: "Caderneta — suas finanças pessoais em dia" },
      {
        property: "og:description",
        content: "Anote gastos e ganhos em segundos e acompanhe o saldo do mês.",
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
      <Dashboard user={user} month={search.mes ?? monthOf(new Date())} />
    </ClientOnly>
  );
}
