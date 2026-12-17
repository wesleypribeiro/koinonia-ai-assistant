"use client";

import { useCallback, useState } from "react";
import ChatConversation from "@/components/ChatConversation";
import BackendUrlSettings from "@/components/BackendUrlSettings";
import FullscreenToggle from "@/components/FullscreenToggle";
import ProviderStatus from "@/components/ProviderStatus";
import TaskListPanel from "@/components/TaskListPanel";
import RecordingToggle from "@/components/RecordingToggle";
import { enterFullscreen, exitFullscreen } from "@/lib/fullscreen";

/**
 * Página inicial — console JARVIS (change jarvis-interface).
 *
 * Console escuro fixo, em coluna única mobile-first: cabeçalho com
 * título e botões de tela cheia e gravação, faixa de status do
 * provedor, avatar 3D da Lili (com fallback para a esfera animada
 * quando o modelo não está disponível), histórico da sessão e
 * compositor. A conversa por texto e voz, a reprodução segmentada e
 * os indicadores de latência vivem no ChatConversation.
 *
 * Modo de gravação (change reels-recording): ao ativar, a faixa de
 * status, o painel da lista de tarefas, o rodapé com a URL do
 * backend e o botão de tela cheia não são renderizados, o console é
 * enquadrado em 9:16 e o navegador entra em tela cheia. Sair da tela
 * cheia pelo Esc NÃO desativa o modo de gravação — só o botão
 * "Parar gravação" desativa.
 *
 * Lista de tarefas (change lista-local-tarefas): escondida no menu
 * hambúrguer do cabeçalho, somente leitura, para o avatar ficar em
 * destaque; recarrega quando uma resposta executa ação na lista.
 */
export default function Home() {
  const [recording, setRecording] = useState(false);
  const [tasksRefreshKey, setTasksRefreshKey] = useState(0);
  const [statusRefreshKey, setStatusRefreshKey] = useState(0);

  const toggleRecording = useCallback(() => {
    if (recording) {
      void exitFullscreen();
      setRecording(false);
    } else {
      void enterFullscreen();
      setRecording(true);
    }
  }, [recording]);

  return (
    <main
      className={`flex h-dvh flex-col items-center gap-4 overflow-hidden bg-[#05080f] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] font-sans text-slate-100 sm:px-8 ${
        recording ? "mx-auto w-full max-w-[calc(100dvh_*_9_/_16)]" : ""
      }`}
    >
      <a
        href="#conversa"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-lg focus:bg-cyan-400 focus:px-4 focus:py-2 focus:text-slate-950"
      >
        Pular para a conversa
      </a>
      <header className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
          Lili AI
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {recording && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-red-300"
            >
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-red-500"
              />
              Gravando
            </p>
          )}
          {!recording && <TaskListPanel refreshKey={tasksRefreshKey} />}
          {!recording && <FullscreenToggle />}
          <RecordingToggle recording={recording} onToggle={toggleRecording} />
        </div>
      </header>
      {!recording && <ProviderStatus refreshKey={statusRefreshKey} />}
      <ChatConversation
        recording={recording}
        onActionsExecuted={() => setTasksRefreshKey((value) => value + 1)}
      />
      {!recording && (
        <BackendUrlSettings
          onSaved={() => {
            setStatusRefreshKey((value) => value + 1);
            setTasksRefreshKey((value) => value + 1);
          }}
        />
      )}
    </main>
  );
}
