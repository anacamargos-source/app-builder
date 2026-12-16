import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { LogOut, MessageCircle, ReceiptText, UserRound } from "lucide-react";
import { toast } from "sonner";

import { LumiMark } from "@/components/lumi/LumiMark";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { AUTH_LOCALE } from "@/lib/finance";

export type AppUser = { id: string; name?: string; email?: string; image?: string | null };

const navClass =
  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground";

export function AppHeader({ user }: { user: AppUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const label = user.name ?? user.email ?? "Minha conta";

  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-5">
          <Link to="/" className="flex items-center gap-2">
            <LumiMark />
            <span className="font-display text-2xl font-semibold tracking-tight">Lumi</span>
          </Link>
          <nav aria-label="Principal" className="flex items-center gap-1">
            <Link to="/" activeOptions={{ exact: true }} className={navClass}>
              <MessageCircle className="size-4" />
              <span className="sr-only sm:not-sr-only">Conversa</span>
            </Link>
            <Link to="/lancamentos" className={navClass}>
              <ReceiptText className="size-4" />
              <span className="sr-only sm:not-sr-only">Lançamentos</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Avatar className="size-8">
            {user.image && <AvatarImage src={user.image} alt="" />}
            <AvatarFallback>{label.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-36 truncate text-sm lg:inline">{label}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const { error } = lovable.auth.openAccount({ locale: AUTH_LOCALE });
              if (error) toast.error("Não foi possível abrir a página da conta.");
            }}
          >
            <UserRound />
            <span className="sr-only md:not-sr-only">Gerenciar conta</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
                if (error) {
                  toast.error("Não foi possível sair. Tente de novo.");
                  return;
                }
                queryClient.clear();
                void router.invalidate();
              })
            }
          >
            <LogOut />
            <span className="sr-only sm:not-sr-only">Sair</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
