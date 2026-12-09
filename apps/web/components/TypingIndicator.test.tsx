import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TypingIndicator from "./TypingIndicator";

describe("TypingIndicator", () => {
  it("renderiza três pontinhos animados", () => {
    const { container } = render(<TypingIndicator />);
    expect(container.querySelectorAll(".typing-dot")).toHaveLength(3);
  });

  it("fica escondido de tecnologias assistivas (a espera já é anunciada pela linha de estado)", () => {
    render(<TypingIndicator />);
    expect(screen.getByTestId("typing-indicator")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });
});
