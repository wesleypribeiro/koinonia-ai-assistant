import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BackendUrlSettings from "./BackendUrlSettings";
import { API_URL_STORAGE_KEY } from "@/lib/config";

describe("BackendUrlSettings", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("mostra o endereço padrão do backend", () => {
    render(<BackendUrlSettings />);
    expect(
      screen.getByText("http://localhost:8000", { selector: "code" }),
    ).toBeInTheDocument();
  });

  it("salva um endereço válido e passa a exibi-lo", async () => {
    render(<BackendUrlSettings />);
    fireEvent.click(screen.getByText("Configurar endereço do backend"));
    fireEvent.change(screen.getByLabelText("Endereço do backend"), {
      target: { value: "http://192.168.1.10:8000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(
      await screen.findByText("http://192.168.1.10:8000", {
        selector: "code",
      }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(API_URL_STORAGE_KEY)).toBe(
      "http://192.168.1.10:8000",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Endereço do backend salvo: http://192.168.1.10:8000.",
    );
  });

  it("rejeita um endereço inválido sem salvar", async () => {
    render(<BackendUrlSettings />);
    fireEvent.click(screen.getByText("Configurar endereço do backend"));
    fireEvent.change(screen.getByLabelText("Endereço do backend"), {
      target: { value: "não-é-uma-url" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Endereço inválido",
    );
    expect(window.localStorage.getItem(API_URL_STORAGE_KEY)).toBeNull();
    expect(
      screen.getByText("http://localhost:8000", { selector: "code" }),
    ).toBeInTheDocument();
  });

  it("limpar o campo restaura o endereço padrão", async () => {
    window.localStorage.setItem(
      API_URL_STORAGE_KEY,
      "http://192.168.1.10:8000",
    );
    render(<BackendUrlSettings />);
    expect(
      screen.getByText("http://192.168.1.10:8000", { selector: "code" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText("Configurar endereço do backend"));
    fireEvent.change(screen.getByLabelText("Endereço do backend"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(
      await screen.findByText("http://localhost:8000", {
        selector: "code",
      }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(API_URL_STORAGE_KEY)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(
      "restaurado para o padrão",
    );
  });

  it("avisa a página ao salvar, para reconsultar status e lista", () => {
    const onSaved = vi.fn();
    render(<BackendUrlSettings onSaved={onSaved} />);
    fireEvent.click(screen.getByText("Configurar endereço do backend"));
    fireEvent.change(screen.getByLabelText("Endereço do backend"), {
      target: { value: "http://192.168.1.15:8000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});

it.each(["gravação", "releitura"])("não confirma falha de %s", (etapa) => {
  localStorage.clear();
  const onSaved = vi.fn();
  render(<BackendUrlSettings onSaved={onSaved} />);
  fireEvent.click(screen.getByText("Configurar endereço do backend"));
  fireEvent.change(screen.getByLabelText("Endereço do backend"), {
    target: { value: "http://192.168.1.20:8000" },
  });
  const spy = vi
    .spyOn(Storage.prototype, etapa === "gravação" ? "setItem" : "getItem")
    .mockImplementationOnce(() => {
      throw new Error("bloqueado");
    });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  spy.mockRestore();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Não foi possível confirmar",
  );
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).toBeNull();
  localStorage.clear();
});
