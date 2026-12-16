import { Info, Landmark, ListOrdered, PieChart, SquarePen, Wallet } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { AppHeader, type AppUser } from "@/components/lumi/AppHeader";
import { ToolResultCards } from "@/components/lumi/FinanceCards";
import { LumiMark } from "@/components/lumi/LumiMark";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useLumiChat, type LumiMessage, type LumiPart } from "@/hooks/use-lumi-chat";
import { EXAMPLE_QUESTIONS, LUMI_GREETING, MAX_MESSAGE_LENGTH } from "@/lib/lumi/chat-protocol";
import { toolLabel } from "@/lib/lumi/tools";

const TOOL_ICONS: Record<string, ReactNode> = {
  listar_contas: <Landmark className="size-4" />,
  consultar_saldos: <Wallet className="size-4" />,
  ultimas_transacoes: <ListOrdered className="size-4" />,
  movimentacoes_por_categoria: <PieChart className="size-4" />,
};

function ToolPartView({ part }: { part: Extract<LumiPart, { type: "tool" }> }) {
  return (
    <div className="grid min-w-0 gap-3">
      <Tool defaultOpen={false} className="mb-0 w-full max-w-md bg-card">
        <ToolHeader
          type="dynamic-tool"
          toolName={part.name}
          state={part.state}
          title={toolLabel(part.name)}
          icon={TOOL_ICONS[part.name]}
          className="[&>div]:min-w-0 [&>div]:flex-wrap [&>div]:text-left"
        />
        <ToolContent>
          <ToolInput input={part.input} />
          <ToolOutput output={part.output} errorText={part.errorText} />
        </ToolContent>
      </Tool>
      {part.state === "output-available" && <ToolResultCards name={part.name} output={part.output} />}
    </div>
  );
}

function AssistantRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <LumiMark className="mt-0.5 size-7" />
      <div className="grid min-w-0 gap-3">{children}</div>
    </div>
  );
}

function MessageView({ message, thinking }: { message: LumiMessage; thinking: boolean }) {
  if (message.role === "user") {
    return (
      <Message from="user">
        <MessageContent className="text-base whitespace-pre-wrap group-[.is-user]:rounded-2xl group-[.is-user]:rounded-br-md group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground">
          {message.parts.map((part) => (part.type === "text" ? part.text : "")).join("")}
        </MessageContent>
      </Message>
    );
  }
  return (
    <Message from="assistant" className="max-w-full">
      <AssistantRow>
        {message.parts.map((part, index) =>
          part.type === "tool" ? (
            <ToolPartView key={part.id} part={part} />
          ) : (
            <MessageContent key={index} className="lumi-prose w-full text-base">
              <MessageResponse>{part.text}</MessageResponse>
            </MessageContent>
          ),
        )}
        {thinking && <Shimmer className="text-base">Pensando…</Shimmer>}
        {message.error && (
          <p role="alert" className="text-sm text-expense">
            {message.error}
          </p>
        )}
      </AssistantRow>
    </Message>
  );
}

export function LumiChat({ user }: { user: AppUser }) {
  const { messages, status, send, stop, reset } = useLumiChat(user.id);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const started = messages.length > 0;
  const last = messages.at(-1);

  useEffect(() => {
    if (status === "ready") inputRef.current?.focus();
  }, [status, started]);

  const ask = (text: string) => {
    void send(text);
    inputRef.current?.focus();
  };

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader user={user} />

      <div role="note" className="border-b bg-secondary/70">
        <p className="mx-auto flex max-w-3xl items-start gap-2 px-4 py-2 text-xs text-muted-foreground sm:text-sm">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong className="font-medium text-foreground">Seus lançamentos · valores em reais.</strong>{" "}
            A Lumi consulta os gastos e ganhos que você registrou. Contas e saldos bancários não estão disponíveis. Ela
            ainda não está conectada à Plaid, à Pluggy nem a nenhum banco.
          </span>
        </p>
      </div>

      <Conversation className="min-h-0">
        <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 py-6">
          <Message from="assistant" className="max-w-full">
            <AssistantRow>
              <p className="font-display text-2xl leading-snug font-medium text-balance sm:text-3xl">
                {LUMI_GREETING}
              </p>
              {!started && (
                <div className="mt-2">
                  <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">
                    Experimente perguntar
                  </p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {EXAMPLE_QUESTIONS.map((question) => (
                      <li key={question}>
                        <button
                          type="button"
                          onClick={() => ask(question)}
                          className="w-full rounded-xl border bg-card px-4 py-3 text-left text-sm shadow-ledger transition-colors hover:border-primary/50 hover:bg-accent"
                        >
                          {question}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </AssistantRow>
          </Message>

          {messages.map((message) => (
            <MessageView
              key={message.id}
              message={message}
              thinking={busy && message === last && message.role === "assistant" && status === "submitted"}
            />
          ))}
        </ConversationContent>
        <ConversationScrollButton aria-label="Ir para o fim da conversa" />
      </Conversation>

      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        {started && (
          <Suggestions className="mb-2" aria-label="Sugestões de perguntas">
            {EXAMPLE_QUESTIONS.map((question) => (
              <Suggestion key={question} suggestion={question} onClick={ask} disabled={busy} />
            ))}
          </Suggestions>
        )}
        <PromptInput
          onSubmit={({ text }) => {
            if (!busy) void send(text);
          }}
          className="bg-card shadow-ledger"
        >
          <PromptInputTextarea
            ref={inputRef}
            autoFocus
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Pergunte sobre seus gastos e ganhos…"
            aria-label="Mensagem para a Lumi"
            className="text-base"
          />
          <PromptInputFooter className="justify-between">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="ghost" size="sm" disabled={!started}>
                  <SquarePen />
                  Nova conversa
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Começar uma nova conversa?</AlertDialogTitle>
                  <AlertDialogDescription>
                    As mensagens atuais serão apagadas deste navegador e não poderão ser recuperadas.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={reset}>Nova conversa</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <PromptInputSubmit status={status} onStop={stop} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
