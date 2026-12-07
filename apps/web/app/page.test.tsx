import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("renderiza o título do projeto", () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { name: "Koinonia AI Assistant" }),
    ).toBeInTheDocument();
  });

  it("exibe a URL do backend configurada", () => {
    render(<Home />);
    expect(
      screen.getByText("http://localhost:8000", { selector: "code" }),
    ).toBeInTheDocument();
  });
});
