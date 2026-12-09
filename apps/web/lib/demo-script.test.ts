import { describe, expect, it } from "vitest";
import { DEMO_SUGGESTIONS } from "./demo-script";

describe("demo-script", () => {
  it("tem 5 falas fixas em português, nenhuma vazia", () => {
    expect(DEMO_SUGGESTIONS).toHaveLength(5);
    for (const suggestion of DEMO_SUGGESTIONS) {
      expect(suggestion.trim().length).toBeGreaterThan(0);
    }
  });

  it("inclui apresentação, capacidades e o modelo RVC", () => {
    expect(DEMO_SUGGESTIONS[0]).toContain("Quem é você?");
    expect(DEMO_SUGGESTIONS[1]).toContain("O que você pode fazer");
    expect(DEMO_SUGGESTIONS[2]).toContain("modelo de voz RVC");
  });
});
