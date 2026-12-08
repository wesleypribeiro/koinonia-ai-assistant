import { describe, expect, it } from "vitest";
import { splitReplyIntoSegments } from "./sentences";

describe("splitReplyIntoSegments", () => {
  it("devolve lista vazia para texto vazio", () => {
    expect(splitReplyIntoSegments("   ")).toEqual([]);
  });

  it("mantém uma frase curta em um único trecho", () => {
    expect(splitReplyIntoSegments("Olá! Tudo bem?")).toEqual([
      "Olá! Tudo bem?",
    ]);
  });

  it("agrupa frases curtas até o limite e divide as demais", () => {
    const segments = splitReplyIntoSegments(
      "Olá! Tudo bem? Eu sou a Koinonia, sua assistente pessoal. " +
        "Posso ajudar com lembretes, resumos e organização do seu dia. " +
        "É só me chamar quando precisar de alguma coisa.",
      65,
    );
    expect(segments).toEqual([
      "Olá! Tudo bem? Eu sou a Koinonia, sua assistente pessoal.",
      "Posso ajudar com lembretes, resumos e organização do seu dia.",
      "É só me chamar quando precisar de alguma coisa.",
    ]);
  });

  it("divide frase única longa na fronteira de palavra", () => {
    const segments = splitReplyIntoSegments(
      "Esta é uma frase muito longa que ultrapassa o limite de caracteres " +
        "e precisa ser dividida sem cortar nenhuma palavra no meio do texto.",
      40,
    );
    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) {
      expect(segment.length).toBeLessThanOrEqual(40);
    }
    expect(segments.join(" ")).toBe(
      "Esta é uma frase muito longa que ultrapassa o limite de caracteres " +
        "e precisa ser dividida sem cortar nenhuma palavra no meio do texto.",
    );
  });

  it("divide em quebras de linha", () => {
    expect(splitReplyIntoSegments("Primeira linha.\nSegunda linha.")).toEqual([
      "Primeira linha. Segunda linha.",
    ]);
  });

  it("não corta frases no meio", () => {
    const segments = splitReplyIntoSegments(
      "O tempo em São José dos Campos está nublado. " +
        "Há chance de chuva à noite, então leve um guarda-chuva.",
      60,
    );
    expect(segments).toEqual([
      "O tempo em São José dos Campos está nublado.",
      "Há chance de chuva à noite, então leve um guarda-chuva.",
    ]);
  });
});
