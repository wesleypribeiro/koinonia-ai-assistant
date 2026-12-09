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
const mockCameraPositionSet = vi.fn();
const mockCameraLookAt = vi.fn();

vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="avatar-canvas">{children}</div>
  ),
  useFrame: () => undefined,
  useThree: (selector: (state: unknown) => unknown) =>
    selector({
      camera: {
        position: { set: mockCameraPositionSet },
        lookAt: mockCameraLookAt,
      },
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

  it("enquadra da cintura para cima ao carregar o modelo", async () => {
    // Cena com a caixa do modelo padrão: 1,7 de altura, base em y = 0,
    // envergadura 1,7 (braços em T).
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.7, 0.4),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(0, 0.85, 0);
    scene.add(mesh);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(mockCameraLookAt).toHaveBeenCalled());
    const positionArgs = mockCameraPositionSet.mock.calls[0];
    expect(positionArgs).toBeDefined();
    expect(positionArgs?.[0]).toBeCloseTo(0, 5);
    expect(positionArgs?.[1]).toBeCloseTo(1.275, 3);
    expect(positionArgs?.[2]).toBeCloseTo(1.55, 2);
    const lookAtArgs = mockCameraLookAt.mock.calls[0];
    expect(lookAtArgs).toBeDefined();
    // `lookAt` recebe o alvo como um único `Vector3`.
    const lookAtTarget = lookAtArgs?.[0] as THREE.Vector3 | undefined;
    expect(lookAtTarget?.x).toBeCloseTo(0, 5);
    expect(lookAtTarget?.y).toBeCloseTo(1.275, 3);
    expect(lookAtTarget?.z).toBeCloseTo(0, 5);
  });

  it("baixa os braços ao carregar o modelo", async () => {
    const scene = new THREE.Group();
    const left = new THREE.Object3D();
    left.name = "LeftShoulder";
    const right = new THREE.Object3D();
    right.name = "RightShoulder";
    scene.add(left, right);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(left.rotation.z).toBeCloseTo(-1.35, 10));
    expect(right.rotation.z).toBeCloseTo(1.35, 10);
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
