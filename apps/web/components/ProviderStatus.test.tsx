import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProviderStatus from "./ProviderStatus";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    blob: async () => new Blob(["FAKE"], { type: "audio/mpeg" }),
  } as Response;
}

const HEALTH_AVAILABLE = {
  status: "ok",
  service: "koinonia-ai-assistant",
  environment: "test",
  rvc: {
    available: true,
    reason: null,
    provider: "rvc-local",
    model: "Eric_Cartman_PTBR",
  },
};

describe("ProviderStatus", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("exibe provedor, modelo e disponibilidade quando o RVC está ativo", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(HEALTH_AVAILABLE));
    render(<ProviderStatus />);
    expect(await screen.findByText("rvc-local")).toBeInTheDocument();
    expect(screen.getByText("Eric_Cartman_PTBR")).toBeInTheDocument();
    expect(screen.getByText("disponível")).toBeInTheDocument();
  });

  it("exibe o motivo quando o provedor está indisponível", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        ...HEALTH_AVAILABLE,
        rvc: {
          available: false,
          reason: "Modelo RVC não configurado.",
          provider: "rvc-local",
          model: null,
        },
      }),
    );
    render(<ProviderStatus />);
    expect(
      await screen.findByText("indisponível", { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Modelo RVC não configurado.", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText("nenhum modelo carregado")).toBeInTheDocument();
  });

  it("exibe o motivo do fallback quando o local assumiu", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        ...HEALTH_AVAILABLE,
        rvc: {
          available: true,
          reason: null,
          provider: "rvc-local",
          model: "Eric_Cartman_PTBR",
          fallback_reason:
            "Provedor rvc-colab indisponível: Endpoint do Colab não configurado.",
        },
      }),
    );
    render(<ProviderStatus />);
    expect(await screen.findByText("rvc-local")).toBeInTheDocument();
    expect(
      screen.getByText("Provedor rvc-colab indisponível:", { exact: false }),
    ).toBeInTheDocument();
  });

  it("não exibe motivo de fallback quando o principal está ativo", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        ...HEALTH_AVAILABLE,
        rvc: {
          available: true,
          reason: null,
          provider: "rvc-colab",
          model: "Eric_Cartman_PTBR",
          fallback_reason: null,
        },
      }),
    );
    render(<ProviderStatus />);
    expect(await screen.findByText("rvc-colab")).toBeInTheDocument();
    expect(screen.queryByText("Fallback:")).not.toBeInTheDocument();
  });

  it("exibe erro quando o backend não responde", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("falha de rede"));
    render(<ProviderStatus />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend indisponível",
    );
  });

  it("refaz a consulta ao acionar Atualizar", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(HEALTH_AVAILABLE));
    render(<ProviderStatus />);
    await screen.findByText("rvc-local");
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    await screen.findByText("rvc-local");
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("reconsulta o /health quando refreshKey muda (endereço salvo)", async () => {
    vi.mocked(fetch)
      .mockRejectedValueOnce(new Error("rede"))
      .mockResolvedValue(jsonResponse(HEALTH_AVAILABLE));
    const { rerender } = render(<ProviderStatus refreshKey={0} />);
    expect(await screen.findByText(/Backend indisponível/)).toBeInTheDocument();
    rerender(<ProviderStatus refreshKey={1} />);
    expect(await screen.findByText("rvc-local")).toBeInTheDocument();
  });
});
