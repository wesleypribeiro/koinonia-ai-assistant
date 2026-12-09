import * as THREE from "three";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LiliAvatar from "./LiliAvatar";
import type { OrbState } from "./AudioOrb";
import { loadAvatarModel } from "@/lib/avatar-loader";

/**
 * O Canvas e o loader são falsos: não há WebGL em jsdom, e a renderização
 * real do modelo só é validada no navegador real (tarefa 4.1). Os
 * intrínsecos do react-three-fiber (`group`, `primitive`, luzes) viram
 * elementos desconhecidos no DOM falso e geram avisos no console — ruído
 * esperado aqui, não falha.
 */
vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="avatar-canvas">{children}</div>
  ),
  useFrame: () => undefined,
  useThree: (selector: (state: unknown) => unknown) =>
    selector({
      camera: { position: { set: vi.fn() }, lookAt: vi.fn() },
    }),
}));

vi.mock("@/lib/avatar-loader", () => ({
  getAvatarModelUrl: () => "/avatar/lili.glb",
  loadAvatarModel: vi.fn(),
}));

const mockedLoad = vi.mocked(loadAvatarModel);
const fakeGltf = { scene: new THREE.Group() };

describe("LiliAvatar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([
    ["idle", "Avatar da Lili — em espera"],
    ["listening", "Avatar da Lili — ouvindo"],
    ["processing", "Avatar da Lili — processando"],
    ["speaking", "Avatar da Lili — falando"],
  ] as [OrbState, string][])(
    "descreve o estado %s para tecnologia assistiva quando o modelo carrega",
    async (state, label) => {
      mockedLoad.mockResolvedValue(fakeGltf as never);
      render(<LiliAvatar state={state} getLevel={() => 0} />);
      expect(await screen.findByRole("img", { name: label })).toHaveAttribute(
        "data-state",
        state,
      );
      expect(screen.getByTestId("avatar-canvas")).toBeInTheDocument();
    },
  );

  it("não mostra o canvas enquanto o modelo carrega", () => {
    mockedLoad.mockReturnValue(new Promise(() => {}));
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    expect(
      screen.getByRole("img", { name: "Avatar da Lili — em espera" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("avatar-canvas")).not.toBeInTheDocument();
  });

  it("avisa quando o modelo falha e não renderiza nada", async () => {
    mockedLoad.mockRejectedValue(new Error("modelo ausente"));
    const onLoadError = vi.fn();
    const { container } = render(
      <LiliAvatar state="idle" getLevel={() => 0} onLoadError={onLoadError} />,
    );
    await waitFor(() => expect(onLoadError).toHaveBeenCalledTimes(1));
    expect(container.firstChild).toBeNull();
  });

  it("renderiza o container com prefers-reduced-motion", async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    mockedLoad.mockResolvedValue(fakeGltf as never);
    render(<LiliAvatar state="speaking" getLevel={() => 1} />);
    expect(
      await screen.findByRole("img", {
        name: "Avatar da Lili — falando",
      }),
    ).toBeInTheDocument();
  });
});
