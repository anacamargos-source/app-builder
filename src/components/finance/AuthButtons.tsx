import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { AUTH_LOCALE } from "@/lib/finance";

const options = { callbackURL: "/", errorCallbackURL: "/", locale: AUTH_LOCALE };

export function AuthButtons() {
  const router = useRouter();
  const done = ({ error }: { error?: unknown }) => {
    if (error) toast.error("Não foi possível concluir a entrada. Tente de novo.");
    else void router.invalidate();
  };

  return (
    <div className="flex flex-wrap gap-3">
      <Button size="lg" onClick={() => void lovable.auth.signUp(options).then(done)}>
        Criar conta
      </Button>
      <Button size="lg" variant="outline" onClick={() => void lovable.auth.signIn(options).then(done)}>
        Entrar
      </Button>
    </div>
  );
}
