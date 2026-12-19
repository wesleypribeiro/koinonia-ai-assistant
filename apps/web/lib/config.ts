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

const apiUrlSchema = z
  .string()
  .url({ abort: true })
  .refine((value) => {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  });

export function isValidBackendUrl(value: string): boolean {
  return apiUrlSchema.safeParse(value.trim()).success;
}

export function backendNetworkError(): string {
  const generic = "Não foi possível consultar o backend.";
  if (
    typeof window === "undefined" ||
    !("__TAURI_INTERNALS__" in window) ||
    !/Android/i.test(navigator.userAgent)
  )
    return generic;
  const host = new URL(getApiBaseUrl()).hostname;
  if (/^(localhost\.?|127(\.\d+){3}|\[::1\])$/i.test(host)) {
    return "O endereço aponta para o próprio celular. Em “Configurar endereço do backend”, informe o IP do Fedora com a porta.";
  }
  return "Confira se o Fedora está na mesma rede Wi-Fi, se o servidor está ativo e se a Lili tem acesso à rede local nas permissões do Android. Depois toque em Atualizar.";
}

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

/** Salva o endereço do backend; confirma a gravação por releitura. */
export function setApiBaseUrl(url: string): boolean {
  const parsed = apiUrlSchema.safeParse(url.trim());
  if (!parsed.success) {
    return false;
  }
  try {
    const value = parsed.data.replace(/\/+$/, "");
    window.localStorage.setItem(API_URL_STORAGE_KEY, value);
    return window.localStorage.getItem(API_URL_STORAGE_KEY) === value;
  } catch {
    return false;
  }
}

/** Remove o endereço configurado e restaura o padrão. */
export function clearApiBaseUrl(): boolean {
  try {
    window.localStorage.removeItem(API_URL_STORAGE_KEY);
    return window.localStorage.getItem(API_URL_STORAGE_KEY) === null;
  } catch {
    return false;
  }
}
