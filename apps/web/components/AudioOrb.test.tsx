import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AudioOrb, { levelToOrbStyle, type OrbState } from "./AudioOrb";

describe("levelToOrbStyle", () => {
  it("silêncio é o estado base", () => {
    expect(levelToOrbStyle(0, false)).toEqual({
      transform: "scale(1.000)",
      boxShadow: "0 0 24px 4px rgba(34, 211, 238, 0.35)",
    });
  });

  it("nível máximo aumenta escala e brilho", () => {
    expect(levelToOrbStyle(1, false)).toEqual({
      transform: "scale(1.350)",
      boxShadow: "0 0 80px 4px rgba(34, 211, 238, 0.80)",
    });
  });

  it("nível acima de 1 é limitado", () => {
    expect(levelToOrbStyle(2, false)).toEqual(levelToOrbStyle(1, false));
  });

  it("movimento reduzido ignora o nível", () => {
    expect(levelToOrbStyle(1, true)).toEqual(levelToOrbStyle(0, false));
  });
});

describe("AudioOrb", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["idle", "Esfera da assistente — em espera"],
    ["listening", "Esfera da assistente — ouvindo"],
    ["processing", "Esfera da assistente — processando"],
    ["speaking", "Esfera da assistente — falando"],
  ] as [OrbState, string][])(
    "descreve o estado %s para tecnologia assistiva",
    (state, label) => {
      render(<AudioOrb state={state} getLevel={() => 0} />);
      expect(screen.getByRole("img", { name: label })).toHaveAttribute(
        "data-state",
        state,
      );
    },
  );

  it("aplica o estilo do nível medido ao montar", () => {
    render(<AudioOrb state="speaking" getLevel={() => 0.5} />);
    const core = screen.getByTestId("audio-orb-core");
    expect(core.style.transform).toBe("scale(1.175)");
    // O jsdom normaliza o box-shadow (ordem e arredondamento do alfa),
    // então o teste verifica o brilho pelo tamanho, não pela string exata.
    expect(core.style.boxShadow).toContain("52px");
  });

  it("fica estática com prefers-reduced-motion, mesmo com nível alto", () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(<AudioOrb state="speaking" getLevel={() => 1} />);
    const core = screen.getByTestId("audio-orb-core");
    expect(core.style.transform).toMatch(/^scale\(1(\.0+)?\)$/);
  });

  it("ocupa o mesmo slot do avatar (container maior no desktop)", () => {
    render(<AudioOrb state="idle" getLevel={() => 0} />);
    const container = screen.getByRole("img", {
      name: "Esfera da assistente — em espera",
    });
    // O fallback é a esfera no mesmo lugar do avatar: o container tem
    // que ter o mesmo tamanho, senão o layout encolhe quando o modelo
    // falha. Ver o teste equivalente em `LiliAvatar.test.tsx`.
    expect(container).toHaveClass("h-60", "w-60");
    expect(container).toHaveClass("sm:h-[min(30rem,44dvh)]");
    expect(container).toHaveClass("sm:w-[min(30rem,44dvh)]");
  });
});
