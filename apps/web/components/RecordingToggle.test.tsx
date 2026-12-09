import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RecordingToggle from "./RecordingToggle";

describe("RecordingToggle", () => {
  it("exibe 'Gravar Reels' fora do modo de gravação", () => {
    render(<RecordingToggle recording={false} onToggle={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Gravar Reels" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("exibe 'Parar gravação' em modo de gravação", () => {
    render(<RecordingToggle recording onToggle={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Parar gravação" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("chama onToggle ao clicar", () => {
    const onToggle = vi.fn();
    render(<RecordingToggle recording={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Gravar Reels" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
