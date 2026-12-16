import { ClientOnly, createFileRoute, redirect } from "@tanstack/react-router";

import { Dashboard } from "@/components/finance/Dashboard";
import { lovable } from "@/integrations/lovable-client";
import { isValidMonth, monthOf } from "@/lib/finance";

export const Route = createFileRoute("/lancamentos")({
  validateSearch: (search: Record<string, unknown>): { mes?: string } => {
    const mes = search["mes"];
    return isValidMonth(mes) ? { mes } : {};
  },
  beforeLoad: ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Lançamentos — Lumi" },
      { name: "description", content: "Anote seus gastos e ganhos e acompanhe o saldo de cada mês." },
      { property: "og:title", content: "Lançamentos — Lumi" },
      { property: "og:description", content: "Anote seus gastos e ganhos e acompanhe o saldo de cada mês." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Lancamentos,
});

function Lancamentos() {
  const { data: session } = lovable.auth.useSession();
  const search = Route.useSearch();
  if (!session) return <div className="min-h-screen" />;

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
