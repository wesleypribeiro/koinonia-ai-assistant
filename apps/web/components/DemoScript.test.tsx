import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DemoScript from "./DemoScript";
import { DEMO_SUGGESTIONS } from "@/lib/demo-script";

describe("DemoScript", () => {
  it("exibe as 5 sugestões de demonstração", () => {
    render(<DemoScript onSelect={vi.fn()} />);
    expect(
      screen.getByRole("region", { name: "Sugestões para a demonstração" }),
    ).toHaveClass("max-h-[20dvh]", "overflow-y-auto");
    for (const suggestion of DEMO_SUGGESTIONS) {
      expect(
        screen.getByRole("button", { name: suggestion }),
      ).toBeInTheDocument();
    }
  });

  it("chama onSelect com o texto ao clicar numa sugestão", () => {
    const onSelect = vi.fn();
    render(<DemoScript onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: DEMO_SUGGESTIONS[0] }));
    expect(onSelect).toHaveBeenCalledWith(DEMO_SUGGESTIONS[0]);
  });

  it("desativa os botões quando ocupado", () => {
    render(<DemoScript disabled onSelect={vi.fn()} />);
    for (const suggestion of DEMO_SUGGESTIONS) {
      expect(screen.getByRole("button", { name: suggestion })).toBeDisabled();
    }
  });
});
