import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  applyBaseSmile,
  applyBlink,
  applyJaw,
  BASE_SMILE_WEIGHT,
  computeHeadshotFraming,
  findHeadBone,
  findMouthControl,
  frameAvatar,
  poseArmsDown,
} from "./avatar-controls";

function morphMesh(dictionary: Record<string, number>): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  mesh.morphTargetDictionary = dictionary;
  mesh.morphTargetInfluences = Object.keys(dictionary).map(() => 0);
  return mesh;
}

describe("findMouthControl", () => {
  it("encontra o blendshape jawOpen com os de piscar", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ jawOpen: 0, eyeBlinkLeft: 1, eyeBlinkRight: 2 }));
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    if (control.kind === "morph") {
      expect(control.jawOpenIndex).toBe(0);
      expect(control.blinkLeftIndex).toBe(1);
      expect(control.blinkRightIndex).toBe(2);
    }
  });

  it("aceita as variações de nome do blendshape de boca", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ mouthOpen: 3 }));
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    if (control.kind === "morph") {
      expect(control.jawOpenIndex).toBe(3);
      expect(control.blinkLeftIndex).toBeNull();
      expect(control.blinkRightIndex).toBeNull();
    }
  });

  it("aceita jaw_open como grafia do blendshape de boca", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ jaw_open: 0 }));
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    if (control.kind === "morph") {
      expect(control.jawOpenIndex).toBe(0);
    }
  });

  it("aceita JawOpen como grafia do blendshape de boca", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ JawOpen: 0 }));
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    if (control.kind === "morph") {
      expect(control.jawOpenIndex).toBe(0);
    }
  });

  it("aceita as variações de nome dos blendshapes de piscar", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ jawOpen: 0, eye_blink_left: 1, EyeBlinkRight: 2 }));
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    if (control.kind === "morph") {
      expect(control.blinkLeftIndex).toBe(1);
      expect(control.blinkRightIndex).toBe(2);
    }
  });

  it("usa o osso da mandíbula quando não há blendshape", () => {
    const scene = new THREE.Group();
    const jaw = new THREE.Object3D();
    jaw.name = "Jaw";
    scene.add(jaw);
    const control = findMouthControl(scene);
    expect(control.kind).toBe("bone");
    if (control.kind === "bone") {
      expect(control.jaw).toBe(jaw);
    }
  });

  it("prefere o blendshape ao osso quando há os dois", () => {
    const scene = new THREE.Group();
    scene.add(morphMesh({ jawOpen: 0 }));
    const jaw = new THREE.Object3D();
    jaw.name = "jaw";
    scene.add(jaw);
    expect(findMouthControl(scene).kind).toBe("morph");
  });

  it("não encontra controle numa cena sem boca", () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
    expect(findMouthControl(scene)).toEqual({ kind: "none" });
  });
});

describe("findHeadBone", () => {
  it("encontra o osso da cabeça", () => {
    const scene = new THREE.Group();
    const head = new THREE.Object3D();
    head.name = "Head";
    scene.add(head);
    expect(findHeadBone(scene)).toBe(head);
  });

  it("retorna null quando não há cabeça", () => {
    expect(findHeadBone(new THREE.Group())).toBeNull();
  });
});

describe("poseArmsDown", () => {
  /** Monta um braço: ombro com o cotovelo filho, apontando para o lado. */
  function arm(
    shoulderName: string,
    elbowName: string,
    elbowOffset: [number, number, number] = [0.5, 0, 0],
  ): { shoulder: THREE.Object3D; elbow: THREE.Object3D } {
    const shoulder = new THREE.Object3D();
    shoulder.name = shoulderName;
    const elbow = new THREE.Object3D();
    elbow.name = elbowName;
    elbow.position.set(...elbowOffset);
    shoulder.add(elbow);
    return { shoulder, elbow };
  }

  /** Direção ombro→cotovelo no mundo, arredondada a 2 casas. */
  function worldDirection(
    shoulder: THREE.Object3D,
    elbow: THREE.Object3D,
  ): [number, number, number] {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    shoulder.getWorldPosition(a);
    elbow.getWorldPosition(b);
    const direction = b.sub(a).normalize();
    // O `+ 0` normaliza o `-0` do arredondamento para `0`.
    const round = (n: number): number => Math.round(n * 100) / 100 + 0;
    return [round(direction.x), round(direction.y), round(direction.z)];
  }

  it("baixa os dois braços para baixo e levemente para fora", () => {
    const scene = new THREE.Group();
    const left = arm("LeftShoulder", "LeftForeArm", [0.5, 0, 0]);
    const right = arm("RightShoulder", "RightForeArm", [-0.5, 0, 0]);
    scene.add(left.shoulder, right.shoulder);
    const report = poseArmsDown(scene);
    expect(report.left.applied).toBe(true);
    expect(report.right.applied).toBe(true);
    expect(report.left.directionBefore).toEqual([1, 0, 0]);
    expect(report.right.directionBefore).toEqual([-1, 0, 0]);
    expect(report.left.directionAfter).toEqual([0.24, -0.97, 0]);
    expect(report.right.directionAfter).toEqual([-0.24, -0.97, 0]);
    // A direção real no mundo confere com o relatório.
    scene.updateMatrixWorld(true);
    expect(worldDirection(left.shoulder, left.elbow)).toEqual([0.24, -0.97, 0]);
    expect(worldDirection(right.shoulder, right.elbow)).toEqual([
      -0.24, -0.97, 0,
    ]);
  });

  it("funciona com o ombro sob um pai rotacionado", () => {
    // A rotação é calculada no espaço do mundo e convertida para o
    // espaço do pai do osso — o resultado não depende da orientação
    // local do rig. É o caso que a tentativa anterior (rotation.z)
    // não cobria: no Avaturn, o Z local do ombro é o eixo de torção.
    const scene = new THREE.Group();
    const spine = new THREE.Object3D();
    spine.name = "Spine2";
    spine.rotation.set(0.2, 0.5, 0.1);
    const left = arm("LeftShoulder", "LeftForeArm", [0.5, 0, 0]);
    const right = arm("RightShoulder", "RightForeArm", [-0.5, 0, 0]);
    spine.add(left.shoulder, right.shoulder);
    scene.add(spine);
    const report = poseArmsDown(scene);
    expect(report.left.applied).toBe(true);
    expect(report.right.applied).toBe(true);
    scene.updateMatrixWorld(true);
    expect(worldDirection(left.shoulder, left.elbow)).toEqual([0.24, -0.97, 0]);
    expect(worldDirection(right.shoulder, right.elbow)).toEqual([
      -0.24, -0.97, 0,
    ]);
  });

  it("não quebra num modelo sem os ombros", () => {
    const scene = new THREE.Group();
    const head = new THREE.Object3D();
    head.name = "Head";
    scene.add(head);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const report = poseArmsDown(scene);
    expect(report.left.applied).toBe(false);
    expect(report.left.shoulderFound).toBe(false);
    expect(report.right.shoulderFound).toBe(false);
    expect(head.rotation.z).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("repousa o ombro presente quando só há um", () => {
    const scene = new THREE.Group();
    const left = arm("LeftShoulder", "LeftForeArm", [0.5, 0, 0]);
    scene.add(left.shoulder);
    const report = poseArmsDown(scene);
    expect(report.left.applied).toBe(true);
    expect(report.right.applied).toBe(false);
    expect(report.right.shoulderFound).toBe(false);
    scene.updateMatrixWorld(true);
    expect(worldDirection(left.shoulder, left.elbow)).toEqual([0.24, -0.97, 0]);
  });

  it("não quebra sem o cotovelo e deixa o braço como está", () => {
    const scene = new THREE.Group();
    const shoulder = new THREE.Object3D();
    shoulder.name = "LeftShoulder";
    shoulder.rotation.set(0.1, 0.2, 0.3);
    scene.add(shoulder);
    const before = shoulder.quaternion.clone();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const report = poseArmsDown(scene);
    expect(report.left.applied).toBe(false);
    expect(report.left.shoulderFound).toBe(true);
    expect(report.left.elbowFound).toBe(false);
    expect(shoulder.quaternion.equals(before)).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("não altera outros ossos", () => {
    const scene = new THREE.Group();
    const head = new THREE.Object3D();
    head.name = "Head";
    const left = arm("LeftShoulder", "LeftForeArm", [0.5, 0, 0]);
    const right = arm("RightShoulder", "RightForeArm", [-0.5, 0, 0]);
    scene.add(left.shoulder, right.shoulder, head);
    poseArmsDown(scene);
    expect(head.rotation.z).toBe(0);
    expect(head.quaternion.equals(new THREE.Quaternion())).toBe(true);
  });

  it("aplicar duas vezes dá o mesmo resultado", () => {
    const scene = new THREE.Group();
    const left = arm("LeftShoulder", "LeftForeArm", [0.5, 0, 0]);
    const right = arm("RightShoulder", "RightForeArm", [-0.5, 0, 0]);
    scene.add(left.shoulder, right.shoulder);
    const first = poseArmsDown(scene);
    const second = poseArmsDown(scene);
    expect(second.left.directionAfter).toEqual(first.left.directionAfter);
    expect(second.right.directionAfter).toEqual(first.right.directionAfter);
    expect(second.left.directionBefore).toEqual(first.left.directionAfter);
    expect(second.right.directionBefore).toEqual(first.right.directionAfter);
  });
});

describe("frameAvatar", () => {
  it("escala para a altura alvo e apoia a base em y = 0", () => {
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 2, 1),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(0.5, 1, 0.5);
    scene.add(mesh);
    frameAvatar(scene);
    expect(scene.scale.x).toBeCloseTo(0.85, 10);
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    box.getSize(size);
    expect(size.y).toBeCloseTo(1.7, 10);
    expect(box.min.y).toBeCloseTo(0, 10);
    expect(box.min.x + box.max.x).toBeCloseTo(0, 10);
  });

  it("não toca numa cena vazia", () => {
    const scene = new THREE.Group();
    frameAvatar(scene);
    expect(scene.scale.x).toBe(1);
    expect(scene.position.y).toBe(0);
  });
});

describe("computeHeadshotFraming", () => {
  // Modelo padrão já enquadrado por `frameAvatar`: 1,7 de altura, base
  // em y = 0, envergadura 1,7 (braços em T).
  function standardBox(): THREE.Box3 {
    return new THREE.Box3(
      new THREE.Vector3(-0.85, 0, -0.2),
      new THREE.Vector3(0.85, 1.7, 0.2),
    );
  }

  it("mira o centro da janela clavícula–cabeça e aproxima a câmera", () => {
    // A distância vem só da janela vertical (base 0,82×altura =
    // 1,394, mira 1,55): meia-janela com margem 0,19 e distância
    // ~0,61 — sem termo horizontal de largura dos ombros.
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    expect(framing.position.x).toBeCloseTo(0, 10);
    expect(framing.position.y).toBeCloseTo(1.55, 2);
    expect(framing.position.z).toBeCloseTo(0.61, 2);
    expect(framing.target.x).toBeCloseTo(0, 10);
    expect(framing.target.y).toBeCloseTo(1.55, 2);
    expect(framing.target.z).toBeCloseTo(0, 10);
    expect(framing.distance).toBeCloseTo(0.61, 2);
    expect(framing.bottomY).toBeCloseTo(1.36, 2);
  });

  it("a janela visível vai da clavícula ao topo da cabeça", () => {
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    const halfHeight =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) *
      (framing.position.z - framing.target.z);
    expect(framing.target.y - halfHeight).toBeCloseTo(1.36, 2);
    expect(framing.target.y + halfHeight).toBeCloseTo(1.74, 2);
  });

  it("a janela NÃO desce até o alto do peito (regressão do c4b1961)", () => {
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    // No enquadramento cabeça-e-ombros o fundo do quadro descia para
    // ~1,25, perto da linha dos seios — e o peito aparecia grande no
    // quadro. No close-up o fundo fica em ~1,36: abaixo da linha dos
    // ombros (~1,45), então entra um pedaço do ombro no quadro, e bem
    // acima da linha dos seios (~1,275), então o peito continua fora.
    expect(framing.bottomY).toBeGreaterThan(1.3);
    expect(framing.bottomY).toBeLessThan(1.45);
    expect(framing.bottomY).toBeCloseTo(1.36, 2);
  });

  it("o fundo desceu em relação ao close-up anterior (regressão do c4f66fe)", () => {
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    // No `c4f66fe` o fundo ficava em ~1,39 e só aparecia a camiseta
    // rosa — o ombro não se distinguia. Com a base em 0,82×altura o
    // fundo desce para ~1,36: a linha dos ombros (~1,45) fica ~0,09
    // acima da base do quadro, um pedaço visível do ombro.
    expect(framing.bottomY).toBeLessThan(1.39);
    const shoulderLine = 1.45;
    expect(shoulderLine - framing.bottomY).toBeGreaterThan(0.05);
  });

  it("os ombros são cortados nas laterais (esperado num retrato)", () => {
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    // Container quadrado: meia-largura visível = meia-altura visível
    // (~0,19), menor que a meia-largura externa dos ombros (~0,22) —
    // os ombros não cabem na horizontal e são cortados nas laterais;
    // a cabeça (~0,11 de meia-largura) cabe com folga.
    const halfWidth =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) *
      (framing.position.z - framing.target.z);
    expect(halfWidth).toBeLessThan(0.22);
    expect(halfWidth).toBeGreaterThan(0.11);
  });

  it("a janela cobre o topo da cabeça no pico da respiração", () => {
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    // A respiração do idle desloca o modelo ±0,01 na vertical: no pico,
    // o topo da cabeça chega a 1,71 e, no vale, a linha dos ombros
    // desce a ~1,44 — a janela precisa cobrir os dois extremos sem
    // cortar a cabeça nem tirar os ombros do quadro.
    const halfHeight =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) *
      (framing.position.z - framing.target.z);
    expect(framing.target.y + halfHeight).toBeGreaterThanOrEqual(1.71);
    expect(framing.target.y - halfHeight).toBeLessThanOrEqual(1.44);
  });

  it("a distância vem só da janela vertical e escala com a altura", () => {
    // Modelo mais baixo (1,6 de altura): base 1,312, mira 1,46,
    // meia-janela com margem 0,18 e distância ~0,57.
    const box = new THREE.Box3(
      new THREE.Vector3(-0.8, 0, -0.2),
      new THREE.Vector3(0.8, 1.6, 0.2),
    );
    const framing = computeHeadshotFraming(box, 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    expect(framing.target.y).toBeCloseTo(1.46, 2);
    expect(framing.distance).toBeCloseTo(0.57, 2);
    expect(framing.bottomY).toBeCloseTo(1.28, 2);
  });

  it("a cabeça ocupa ~55% da altura do quadro", () => {
    // A cabeça (queixo ~1,47 à coroa ~1,68, ~0,21) sobre a altura
    // visível do quadro (~0,38): ~55% do quadro — close-up de
    // retrato, um pouco mais aberto que os ~60–65% do `c4f66fe`,
    // para entrar um pedaço do ombro na base.
    const framing = computeHeadshotFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    const halfVisible =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) * framing.distance;
    const headHeight = 0.21;
    const ratio = headHeight / (2 * halfVisible);
    expect(ratio).toBeGreaterThanOrEqual(0.52);
    expect(ratio).toBeLessThanOrEqual(0.58);
  });

  it("acompanha o centro do modelo quando ele não está na origem", () => {
    const box = new THREE.Box3(
      new THREE.Vector3(-0.55, 0.2, -0.2),
      new THREE.Vector3(1.15, 1.9, 0.2),
    );
    const framing = computeHeadshotFraming(box, 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    expect(framing.position.x).toBeCloseTo(0.3, 10);
    expect(framing.target.x).toBeCloseTo(0.3, 10);
    expect(framing.target.y).toBeCloseTo(1.75, 2);
  });

  it("retorna null para caixa vazia ou degenerada e FOV inválido", () => {
    expect(computeHeadshotFraming(new THREE.Box3(), 35)).toBeNull();
    const flat = new THREE.Box3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 1),
    );
    expect(computeHeadshotFraming(flat, 35)).toBeNull();
    expect(computeHeadshotFraming(standardBox(), 0)).toBeNull();
  });
});

describe("applyBaseSmile", () => {
  it("escreve o peso no blendshape mouthSmile", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ mouthSmile: 0, jawOpen: 1 });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(BASE_SMILE_WEIGHT);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
    // A boca não é tocada pelo sorriso.
    expect(mesh.morphTargetInfluences?.[1]).toBe(0);
  });

  it("aceita as variações de nome do sorriso", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ mouth_smile: 0 });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
  });

  it("usa os laterais quando não há mouthSmile", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ mouthSmileLeft: 0, mouthSmileRight: 1 });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[1]).toBe(0.8);
  });

  it("prefere o mouthSmile aos laterais", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({
      mouthSmile: 0,
      mouthSmileLeft: 1,
      mouthSmileRight: 2,
    });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[1]).toBe(0);
    expect(mesh.morphTargetInfluences?.[2]).toBe(0);
  });

  it("não faz nada sem morphs de sorriso", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ jawOpen: 0, eyeBlinkLeft: 1 });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(0);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0);
    expect(mesh.morphTargetInfluences?.[1]).toBe(0);
  });

  it("não faz nada numa cena sem morphs", () => {
    expect(applyBaseSmile(new THREE.Group())).toBe(0);
  });

  it("não briga com a boca nem com o piscar", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({
      jawOpen: 0,
      eyeBlinkLeft: 1,
      eyeBlinkRight: 2,
      mouthSmile: 3,
    });
    scene.add(mesh);
    const control = findMouthControl(scene);
    applyBaseSmile(scene);
    applyJaw(control, 0.7);
    applyBlink(control, 0.5);
    // Cada animação escreve só no seu índice: o sorriso fica em 0,8
    // enquanto a boca abre e o piscar pesa.
    expect(mesh.morphTargetInfluences?.[3]).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.7);
    expect(mesh.morphTargetInfluences?.[1]).toBe(0.5);
    expect(mesh.morphTargetInfluences?.[2]).toBe(0.5);
  });

  it("o sorriso permanece durante a fala, quadro a quadro", () => {
    // O sorriso é escrito uma única vez ao carregar o modelo e o loop
    // por quadro (`useFrame`) só escreve nos índices de `jawOpen` e
    // de piscar — então, falando, a boca abre com o `jawOpen` e os
    // cantos continuam levantados. Simula 5 quadros com `speaking`
    // (nível de áudio variando) e confirma o peso do sorriso depois
    // de cada um.
    const scene = new THREE.Group();
    const mesh = morphMesh({
      jawOpen: 0,
      eyeBlinkLeft: 1,
      eyeBlinkRight: 2,
      mouthSmile: 3,
    });
    scene.add(mesh);
    const control = findMouthControl(scene);
    applyBaseSmile(scene);
    for (const [level, blink] of [
      [0.2, 0],
      [0.7, 0],
      [1, 0.5],
      [0.4, 1],
      [0, 0],
    ]) {
      applyJaw(control, level);
      applyBlink(control, blink);
      expect(mesh.morphTargetInfluences?.[3]).toBe(0.8);
      expect(mesh.morphTargetInfluences?.[0]).toBe(level);
    }
  });

  it("aplicar duas vezes dá o mesmo resultado", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ mouthSmile: 0 });
    scene.add(mesh);
    expect(applyBaseSmile(scene)).toBe(0.8);
    expect(applyBaseSmile(scene)).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
  });

  it("prefere o mesh do controle de boca", () => {
    // O rosto visível é o mesh do `jawOpen`: o sorriso cai nele, e
    // não no primeiro mesh com `mouthSmile` na ordem da cena.
    const scene = new THREE.Group();
    const face = morphMesh({ jawOpen: 0, mouthSmile: 1 });
    const other = morphMesh({ mouthSmile: 0 });
    scene.add(face, other);
    const control = findMouthControl(scene);
    expect(control.kind).toBe("morph");
    expect(applyBaseSmile(scene, control)).toBe(0.8);
    expect(face.morphTargetInfluences?.[1]).toBe(0.8);
    expect(other.morphTargetInfluences?.[0]).toBe(0);
  });

  it("usa a busca na cena quando o controle não tem o sorriso", () => {
    const scene = new THREE.Group();
    const face = morphMesh({ jawOpen: 0 });
    const other = morphMesh({ mouthSmile: 0 });
    scene.add(face, other);
    const control = findMouthControl(scene);
    expect(applyBaseSmile(scene, control)).toBe(0.8);
    expect(other.morphTargetInfluences?.[0]).toBe(0.8);
    expect(face.morphTargetInfluences?.[0]).toBe(0);
  });

  it("usa a busca na cena quando o controle é por osso", () => {
    const scene = new THREE.Group();
    const jaw = new THREE.Object3D();
    jaw.name = "Jaw";
    const mesh = morphMesh({ mouthSmile: 0 });
    scene.add(jaw, mesh);
    const control = findMouthControl(scene);
    expect(control.kind).toBe("bone");
    expect(applyBaseSmile(scene, control)).toBe(0.8);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.8);
  });

  it("prefere os laterais do controle ao simétrico de outro mesh", () => {
    // O controle de boca é o rosto: os laterais dele valem mais que o
    // simétrico de outro mesh (ex.: olhos).
    const scene = new THREE.Group();
    const face = morphMesh({
      jawOpen: 0,
      mouthSmileLeft: 1,
      mouthSmileRight: 2,
    });
    const other = morphMesh({ mouthSmile: 0 });
    scene.add(face, other);
    const control = findMouthControl(scene);
    expect(applyBaseSmile(scene, control)).toBe(0.8);
    expect(face.morphTargetInfluences?.[1]).toBe(0.8);
    expect(face.morphTargetInfluences?.[2]).toBe(0.8);
    expect(other.morphTargetInfluences?.[0]).toBe(0);
  });
});

describe("applyJaw", () => {
  it("escreve o peso no blendshape", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ jawOpen: 0 });
    scene.add(mesh);
    const control = findMouthControl(scene);
    applyJaw(control, 0.7);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0.7);
  });

  it("gira o osso da mandíbula", () => {
    const scene = new THREE.Group();
    const jaw = new THREE.Object3D();
    jaw.name = "Jaw";
    scene.add(jaw);
    const control = findMouthControl(scene);
    applyJaw(control, 1);
    expect(jaw.rotation.x).toBeCloseTo(0.3, 10);
  });

  it("não faz nada sem controle", () => {
    expect(() => applyJaw({ kind: "none" }, 1)).not.toThrow();
  });
});

describe("applyBlink", () => {
  it("escreve o peso nos blendshapes de piscar", () => {
    const scene = new THREE.Group();
    const mesh = morphMesh({ jawOpen: 0, eyeBlinkLeft: 1, eyeBlinkRight: 2 });
    scene.add(mesh);
    const control = findMouthControl(scene);
    applyBlink(control, 0.5);
    expect(mesh.morphTargetInfluences?.[1]).toBe(0.5);
    expect(mesh.morphTargetInfluences?.[2]).toBe(0.5);
    expect(mesh.morphTargetInfluences?.[0]).toBe(0);
  });

  it("não faz nada sem blendshape de boca", () => {
    const scene = new THREE.Group();
    const jaw = new THREE.Object3D();
    jaw.name = "Jaw";
    scene.add(jaw);
    expect(() => applyBlink(findMouthControl(scene), 1)).not.toThrow();
  });
});
