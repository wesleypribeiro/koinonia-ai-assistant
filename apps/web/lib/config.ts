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
});

export const config = envSchema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});

export type AppConfig = z.infer<typeof envSchema>;
