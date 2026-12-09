import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  applyBlink,
  applyJaw,
  computeWaistUpFraming,
  findHeadBone,
  findMouthControl,
  frameAvatar,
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

describe("computeWaistUpFraming", () => {
  // Modelo padrão já enquadrado por `frameAvatar`: 1,7 de altura, base
  // em y = 0, envergadura 1,7 (braços em T).
  function standardBox(): THREE.Box3 {
    return new THREE.Box3(
      new THREE.Vector3(-0.85, 0, -0.2),
      new THREE.Vector3(0.85, 1.7, 0.2),
    );
  }

  it("mira o centro da região cintura–cabeça e aproxima a câmera", () => {
    const framing = computeWaistUpFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    expect(framing.position.x).toBeCloseTo(0, 10);
    expect(framing.position.y).toBeCloseTo(1.275, 10);
    expect(framing.position.z).toBeCloseTo(1.55, 2);
    expect(framing.target.x).toBeCloseTo(0, 10);
    expect(framing.target.y).toBeCloseTo(1.275, 10);
    expect(framing.target.z).toBeCloseTo(0, 10);
  });

  it("a janela vertical cobre do quadril ao topo da cabeça", () => {
    const framing = computeWaistUpFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    const halfHeight =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) *
      (framing.position.z - framing.target.z);
    expect(framing.target.y - halfHeight).toBeLessThanOrEqual(0.85);
    expect(framing.target.y + halfHeight).toBeGreaterThanOrEqual(1.7);
  });

  it("a janela horizontal deixa os braços em T fora do quadro", () => {
    const framing = computeWaistUpFraming(standardBox(), 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    // Container quadrado: meia-largura visível = meia-altura visível.
    const halfWidth =
      Math.tan(THREE.MathUtils.degToRad(35) / 2) *
      (framing.position.z - framing.target.z);
    // A envergadura (1,7) é bem maior que a largura visível (~0,98):
    // mãos, antebraços e cotovelos ficam fora; ombros e parte do braço
    // continuam visíveis, como num retrato de meio corpo.
    expect(halfWidth).toBeLessThan(0.85);
    expect(halfWidth).toBeGreaterThan(0.22);
  });

  it("acompanha o centro do modelo quando ele não está na origem", () => {
    const box = new THREE.Box3(
      new THREE.Vector3(-0.55, 0.2, -0.2),
      new THREE.Vector3(1.15, 1.9, 0.2),
    );
    const framing = computeWaistUpFraming(box, 35);
    expect(framing).not.toBeNull();
    if (framing === null) {
      return;
    }
    expect(framing.position.x).toBeCloseTo(0.3, 10);
    expect(framing.target.x).toBeCloseTo(0.3, 10);
    expect(framing.target.y).toBeCloseTo(1.475, 10);
  });

  it("retorna null para caixa vazia ou degenerada e FOV inválido", () => {
    expect(computeWaistUpFraming(new THREE.Box3(), 35)).toBeNull();
    const flat = new THREE.Box3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 1),
    );
    expect(computeWaistUpFraming(flat, 35)).toBeNull();
    expect(computeWaistUpFraming(standardBox(), 0)).toBeNull();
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
