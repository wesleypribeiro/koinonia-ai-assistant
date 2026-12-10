import { z } from "zod";

/**
 * Configuração pública do frontend, validada com Zod.
 *
 * Somente variáveis NEXT_PUBLIC_* chegam aqui. Nenhuma chave de API ou
 * segredo pode ser lido neste módulo: segredos vivem exclusivamente no
 * backend (apps/api).
 */
const envSchema = z.object({
  NEXT_PUBLIC_API_URL: z
    .string()
    .url("NEXT_PUBLIC_API_URL deve ser uma URL válida")
    .default("http://localhost:8000"),
  NEXT_PUBLIC_WAKE_WORD_MODEL_URL: z
    .string()
    .startsWith(
      "/",
      "NEXT_PUBLIC_WAKE_WORD_MODEL_URL deve ser um caminho local (ex.: /wake-word)",
    )
    .default("/wake-word"),
});

export const config = envSchema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_WAKE_WORD_MODEL_URL: process.env.NEXT_PUBLIC_WAKE_WORD_MODEL_URL,
});

export type AppConfig = z.infer<typeof envSchema>;

/**
 * Endereço do backend configurável na interface (change
 * versoes-fedora-android, tarefa 1.5).
 *
 * O `NEXT_PUBLIC_API_URL` continua sendo a fonte e o padrão, mas o app
 * ganha um endereço editável sem recompilar — usado pelo Android (IP
 * da rede local, túnel ou VPN) e por qualquer aparelho que não rode o
 * backend em `localhost`. O endereço é configuração pública (não é
 * segredo) e vive só no `localStorage` deste navegador; limpar o campo
 * na interface restaura o padrão.
 */
export const API_URL_STORAGE_KEY = "koinonia.apiUrl";

const apiUrlSchema = z.string().url();

/** Endereço efetivo do backend: o configurado, ou o padrão. */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(API_URL_STORAGE_KEY);
      if (stored !== null) {
        const parsed = apiUrlSchema.safeParse(stored.trim());
        if (parsed.success) {
          return parsed.data.replace(/\/+$/, "");
        }
      }
    } catch {
      // `localStorage` indisponível (navegação privada, por exemplo):
      // usa o padrão sem quebrar a conversa.
    }
  }
  return config.NEXT_PUBLIC_API_URL;
}

/** Salva o endereço do backend; devolve false quando a URL é inválida. */
export function setApiBaseUrl(url: string): boolean {
  const parsed = apiUrlSchema.safeParse(url.trim());
  if (!parsed.success) {
    return false;
  }
  try {
    window.localStorage.setItem(
      API_URL_STORAGE_KEY,
      parsed.data.replace(/\/+$/, ""),
    );
  } catch {
    return false;
  }
  return true;
}

/** Remove o endereço configurado e restaura o padrão. */
export function clearApiBaseUrl(): void {
  try {
    window.localStorage.removeItem(API_URL_STORAGE_KEY);
  } catch {
    // `localStorage` indisponível: nada a remover.
  }
}
