import ChatConversation from "@/components/ChatConversation";
import ProviderStatus from "@/components/ProviderStatus";
import { config } from "@/lib/config";

/**
 * Página inicial — conversa por texto e voz (change voice-conversation-core).
 *
 * A interface JARVIS, a esfera animada e o modo tela cheia pertencem a
 * changes futuras e não entram aqui.
 */
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 bg-zinc-50 px-8 py-10 font-sans dark:bg-black">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
        Koinonia AI Assistant
      </h1>
      <p className="max-w-md text-center text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        Converse por texto ou voz, em português brasileiro.
      </p>
      <ProviderStatus />
      <ChatConversation />
      <p className="text-sm text-zinc-500 dark:text-zinc-500">
        Backend: <code>{config.NEXT_PUBLIC_API_URL}</code>
      </p>
    </main>
  );
}
