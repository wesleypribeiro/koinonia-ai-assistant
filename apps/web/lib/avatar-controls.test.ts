import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  applyBlink,
  applyJaw,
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
