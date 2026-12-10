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

  it("enquadra cabeça-e-ombros ao carregar o modelo", async () => {
    // Cena com a caixa do modelo padrão: 1,7 de altura, base em y = 0,
    // envergadura 1,7 (braços em T). A largura externa dos ombros é a
    // estimativa antropométrica (~0,26×altura) e manda na distância
    // (~0,88), acima da distância da janela vertical (0,67).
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
    expect(positionArgs?.[1]).toBeCloseTo(1.53, 3);
    expect(positionArgs?.[2]).toBeCloseTo(0.88, 2);
    const lookAtArgs = mockCameraLookAt.mock.calls[0];
    expect(lookAtArgs).toBeDefined();
    // `lookAt` recebe o alvo como um único `Vector3`.
    const lookAtTarget = lookAtArgs?.[0] as THREE.Vector3 | undefined;
    expect(lookAtTarget?.x).toBeCloseTo(0, 5);
    expect(lookAtTarget?.y).toBeCloseTo(1.53, 3);
    expect(lookAtTarget?.z).toBeCloseTo(0, 5);
  });

  it("ignora os ossos dos ombros no enquadramento", async () => {
    // Regressão da correção 6a318df: as origens dos ossos ficam
    // juntas, perto da clavícula (±0,18), e medir a largura por elas
    // subestimava a largura externa — a câmera nunca afastava e o
    // enquadramento não mudava no navegador. A referência agora é
    // antropométrica (~0,26×altura) e a distância é ~0,88 com ou sem
    // os ossos na cena.
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.7, 0.4),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(0, 0.85, 0);
    scene.add(mesh);
    const left = new THREE.Object3D();
    left.name = "LeftShoulder";
    left.position.set(-0.18, 1.45, 0);
    const right = new THREE.Object3D();
    right.name = "RightShoulder";
    right.position.set(0.18, 1.45, 0);
    scene.add(left, right);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(mockCameraLookAt).toHaveBeenCalled());
    const positionArgs = mockCameraPositionSet.mock.calls[0];
    expect(positionArgs?.[1]).toBeCloseTo(1.53, 3);
    expect(positionArgs?.[2]).toBeCloseTo(0.88, 2);
  });

  it("registra o enquadramento no console ao carregar o modelo", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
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
    const call = info.mock.calls.find(
      (args) => args[0] === "[LiliAvatar] enquadramento:",
    );
    expect(call).toBeDefined();
    const values = call?.[1] as {
      distância: number;
      larguraOmbros: number;
      miraY: number;
    };
    expect(values.distância).toBeCloseTo(0.88, 2);
    expect(values.larguraOmbros).toBeCloseTo(0.44, 2);
    expect(values.miraY).toBeCloseTo(1.53, 2);
    info.mockRestore();
  });

  it("aplica o sorriso base ao carregar o modelo", async () => {
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    mesh.morphTargetDictionary = { mouthSmile: 0, jawOpen: 1 };
    mesh.morphTargetInfluences = [0, 0];
    scene.add(mesh);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(mesh.morphTargetInfluences?.[0]).toBe(0.35));
    // A boca não é tocada pelo sorriso.
    expect(mesh.morphTargetInfluences?.[1]).toBe(0);
  });

  it("aplica o sorriso no mesh do controle de boca", async () => {
    // O rosto visível é o mesh do `jawOpen`: o sorriso cai nele, e
    // não no primeiro mesh com `mouthSmile` na ordem da cena.
    const scene = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    face.morphTargetDictionary = { jawOpen: 0, mouthSmile: 1 };
    face.morphTargetInfluences = [0, 0];
    const other = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    other.morphTargetDictionary = { mouthSmile: 0 };
    other.morphTargetInfluences = [0];
    scene.add(face, other);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(face.morphTargetInfluences?.[1]).toBe(0.35));
    expect(other.morphTargetInfluences?.[0]).toBe(0);
  });

  it("não quebra sem o morph de sorriso", async () => {
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    mesh.morphTargetDictionary = { jawOpen: 0 };
    mesh.morphTargetInfluences = [0];
    scene.add(mesh);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    await waitFor(() => expect(mockCameraLookAt).toHaveBeenCalled());
    expect(mesh.morphTargetInfluences?.[0]).toBe(0);
  });

  it("baixa os braços ao carregar o modelo", async () => {
    // Ombros com os cotovelos filhos, apontando para os lados (pose T).
    const scene = new THREE.Group();
    const left = new THREE.Object3D();
    left.name = "LeftShoulder";
    const leftElbow = new THREE.Object3D();
    leftElbow.name = "LeftForeArm";
    leftElbow.position.set(0.5, 0, 0);
    left.add(leftElbow);
    const right = new THREE.Object3D();
    right.name = "RightShoulder";
    const rightElbow = new THREE.Object3D();
    rightElbow.name = "RightForeArm";
    rightElbow.position.set(-0.5, 0, 0);
    right.add(rightElbow);
    scene.add(left, right);
    mockedLoad.mockResolvedValue({ scene } as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    await screen.findByTestId("avatar-canvas");
    // A direção ombro→cotovelo no mundo aponta para baixo e levemente
    // para fora depois da pose (a direção é invariante ao enquadramento
    // — escala e translação uniformes não a mudam).
    await waitFor(() => {
      scene.updateMatrixWorld(true);
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      left.getWorldPosition(a);
      leftElbow.getWorldPosition(b);
      const leftDirection = b.sub(a).normalize();
      expect(leftDirection.x).toBeCloseTo(0.24, 2);
      expect(leftDirection.y).toBeCloseTo(-0.97, 2);
      expect(leftDirection.z).toBeCloseTo(0, 2);
    });
    scene.updateMatrixWorld(true);
    const c = new THREE.Vector3();
    const d = new THREE.Vector3();
    right.getWorldPosition(c);
    rightElbow.getWorldPosition(d);
    const rightDirection = d.sub(c).normalize();
    expect(rightDirection.x).toBeCloseTo(-0.24, 2);
    expect(rightDirection.y).toBeCloseTo(-0.97, 2);
    expect(rightDirection.z).toBeCloseTo(0, 2);
  });

  it("usa um container maior no desktop sem estourar o celular", async () => {
    mockedLoad.mockResolvedValue(fakeGltf as never);
    render(<LiliAvatar state="idle" getLevel={() => 0} />);
    const container = await screen.findByRole("img", {
      name: "Avatar da Lili — em espera",
    });
    // No desktop o container é min(480 px, 44dvh): em 1080p dá ~475 px
    // (o avatar preenche ~91% dele) e o teto em dvh garante que ele
    // caiba no console 9:16 do modo Reels sem rolagem horizontal. No
    // celular continua 240 px (h-60 w-60), que cabe numa viewport de
    // 360 px com a margem lateral do console.
    expect(container).toHaveClass("h-60", "w-60");
    expect(container).toHaveClass("sm:h-[min(30rem,44dvh)]");
    expect(container).toHaveClass("sm:w-[min(30rem,44dvh)]");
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
