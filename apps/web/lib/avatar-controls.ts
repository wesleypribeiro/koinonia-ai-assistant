/**
 * Controles do modelo do avatar da Lili (change avatar-lili).
 *
 * O `.glb` vem de uma ferramenta externa (Avaturn, plano Basic gratuito),
 * e o formato exato do rig pode variar. Por isso o componente não assume
 * um modelo específico: ele procura os controles de animação na cena
 * carregada e degrada com graça quando não os encontra.
 *
 * Boca, nesta ordem:
 * 1. blendshape `jawOpen` (o Avaturn exporta blendshapes ARKit, incluindo
 *    `jawOpen` e os de piscar) — a boca segue o nível de áudio;
 * 2. osso da mandíbula (nó cujo nome contém "jaw") — a boca abre por
 *    rotação do osso;
 * 3. nenhum dos dois — sem morfologia de boca (a animação idle e o
 *    fallback continuam funcionando).
 *
 * Os nomes de blendshape são comparados normalizados (minúsculas, sem
 * `_`), então as grafias `jawOpen`, `JawOpen`, `jaw_open` e `mouthOpen`
 * são equivalentes; os de piscar seguem o mesmo padrão ARKit
 * (`eyeBlinkLeft` / `eyeBlinkRight`, com as mesmas variações de grafia).
 *
 * O modelo precisa ser do tipo T2 do Avaturn (animável, com blendshapes
 * ARKit): o tipo T1 tem o rosto estático, sem morph targets nem osso da
 * mandíbula, e cai em "nenhum controle" — foi o que a verificação 4.1
 * encontrou no primeiro `.glb` gerado.
 */

import * as THREE from "three";

/** Altura alvo do modelo enquadrado, em unidades da cena. */
const TARGET_HEIGHT = 1.7;

/** FOV vertical da câmera do avatar, em graus (o mesmo do `<Canvas>`). */
export const AVATAR_CAMERA_FOV = 35;

/**
 * Fração da altura do modelo onde fica a base do plano de busto: o
 * corte fica logo acima dos seios, no alto do peito (a linha dos seios
 * fica perto de 0,75×altura e a dos ombros perto de 0,85×altura) —
 * então a janela vai daqui até o topo da cabeça.
 */
const BUST_FRACTION = 0.8;

/**
 * Folga ao redor do enquadramento (a cabeça não encosta no topo do
 * quadro e o corte fica acima dos seios): a meia-altura visível é a
 * da janela peito–cabeça vezes esta margem. A janela é estreita
 * (meia-janela 0,17), então a respiração do idle (±0,03 na vertical)
 * pesa: o valor mínimo é 1,18 — (0,17 + 0,03) / 0,17 — para a cabeça
 * não cortar no pico da respiração (topo 1,73); e o teto é ~1,32,
 * acima do qual o fundo do quadro desce abaixo da linha dos seios
 * (~1,275) no pico da respiração. Com 1,25 sobra ~0,01 de folga nas
 * duas pontas, e o peito–cabeça (0,34) preenche 80% da altura do
 * quadro — um plano de busto, com a cabeça ocupando ~54% do quadro.
 */
const FRAME_MARGIN = 1.25;

export type BustFraming = {
  /** Posição da câmera, na frente do modelo e na altura da mira. */
  position: THREE.Vector3;
  /** Ponto para onde a câmera olha: o centro da região peito–cabeça. */
  target: THREE.Vector3;
};

/**
 * Enquadramento em plano de busto a partir da bounding box do modelo
 * já enquadrado por `frameAvatar` (base em y = 0, altura ~1,7): a
 * janela vertical vai do alto do peito (corte acima dos seios) até o
 * topo da cabeça, com folga; a distância da câmera sai dessa
 * meia-altura e do FOV. Os ombros são cortados nas laterais do quadro
 * — esperado num plano de busto, não é defeito. A pose dos braços não
 * entra neste cálculo — `poseArmsDown` baixa os braços antes do
 * enquadramento, então no quadro os braços aparecem ao lado do corpo,
 * cortados na base do quadro. Retorna null quando a caixa é vazia ou
 * degenerada, ou o FOV é inválido, e a câmera não deve ser tocada
 * nesses casos.
 */
export function computeBustFraming(
  box: THREE.Box3,
  fovDegrees: number,
): BustFraming | null {
  const size = new THREE.Vector3();
  box.getSize(size);
  if (
    !Number.isFinite(size.y) ||
    size.y <= 0 ||
    !Number.isFinite(fovDegrees) ||
    fovDegrees <= 0 ||
    fovDegrees >= 180
  ) {
    return null;
  }
  const center = new THREE.Vector3();
  box.getCenter(center);
  const bottomY = box.min.y + BUST_FRACTION * size.y;
  const topY = box.max.y;
  const aimY = (bottomY + topY) / 2;
  const halfHeight = ((topY - bottomY) / 2) * FRAME_MARGIN;
  const distance =
    halfHeight / Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2);
  return {
    position: new THREE.Vector3(center.x, aimY, center.z + distance),
    target: new THREE.Vector3(center.x, aimY, center.z),
  };
}

/**
 * Normaliza um nome de morph target para comparação: minúsculas e sem
 * `_` — assim `jawOpen`, `JawOpen` e `jaw_open` são o mesmo nome, e o
 * mesmo vale para os de piscar. O Avaturn não documenta uma grafia
 * única, então a comparação não pode depender de maiúsculas nem de
 * sublinhados.
 */
function normalizeMorphName(name: string): string {
  return name.toLowerCase().replace(/_/g, "");
}

/** Nomes aceitos para a boca, já normalizados (ver `normalizeMorphName`). */
const JAW_MORPH_NAMES = ["jawopen", "mouthopen"];
const BLINK_LEFT_NAMES = ["eyeblinkleft"];
const BLINK_RIGHT_NAMES = ["eyeblinkright"];

export type MouthControl =
  | {
      kind: "morph";
      mesh: THREE.Mesh;
      jawOpenIndex: number;
      blinkLeftIndex: number | null;
      blinkRightIndex: number | null;
    }
  | { kind: "bone"; jaw: THREE.Object3D }
  | { kind: "none" };

function morphIndex(mesh: THREE.Mesh, names: string[]): number | null {
  const dictionary = mesh.morphTargetDictionary;
  if (dictionary === undefined) {
    return null;
  }
  const byNormalizedName = new Map<string, number>();
  for (const [key, index] of Object.entries(dictionary)) {
    byNormalizedName.set(normalizeMorphName(key), index);
  }
  for (const name of names) {
    const index = byNormalizedName.get(normalizeMorphName(name));
    if (typeof index === "number") {
      return index;
    }
  }
  return null;
}

/**
 * Procura o controle de boca na cena: primeiro o blendshape `jawOpen`
 * (com os de piscar no mesmo mesh, quando existirem); senão, o osso da
 * mandíbula; senão, nenhum.
 */
export function findMouthControl(scene: THREE.Object3D): MouthControl {
  const morphMeshes: THREE.Mesh[] = [];
  let jawBone: THREE.Object3D | null = null;

  scene.traverse((object) => {
    if (
      (object as THREE.Mesh).isMesh === true &&
      (object as THREE.Mesh).morphTargetDictionary !== undefined
    ) {
      morphMeshes.push(object as THREE.Mesh);
    }
    if (jawBone === null && /jaw/i.test(object.name)) {
      jawBone = object;
    }
  });

  // Os blendshapes de piscar podem estar em outro mesh (olhos), então
  // são procurados em todos os meshes com morfologia.
  let blinkLeftIndex: number | null = null;
  let blinkRightIndex: number | null = null;
  for (const mesh of morphMeshes) {
    if (blinkLeftIndex === null) {
      blinkLeftIndex = morphIndex(mesh, BLINK_LEFT_NAMES);
    }
    if (blinkRightIndex === null) {
      blinkRightIndex = morphIndex(mesh, BLINK_RIGHT_NAMES);
    }
  }

  for (const mesh of morphMeshes) {
    const jawOpenIndex = morphIndex(mesh, JAW_MORPH_NAMES);
    if (jawOpenIndex !== null) {
      return {
        kind: "morph",
        mesh,
        jawOpenIndex,
        blinkLeftIndex,
        blinkRightIndex,
      };
    }
  }
  if (jawBone !== null) {
    return { kind: "bone", jaw: jawBone };
  }
  return { kind: "none" };
}

/** Procura o osso da cabeça (para a rotação idle); null quando não há. */
export function findHeadBone(scene: THREE.Object3D): THREE.Object3D | null {
  let head: THREE.Object3D | null = null;
  scene.traverse((object) => {
    if (head === null && /^head$/i.test(object.name)) {
      head = object;
    }
  });
  return head;
}

/**
 * Componente lateral da direção desejada do braço: 0,25 para fora
 * contra 1 para baixo — o ângulo de ~77° sai daqui
 * (atan(1 / 0,25) ≈ 76°), não de uma constante de rotação.
 */
const ARM_DOWN_OUTWARD = 0.25;

/** Procura um osso pelo nome exato (sem diferenciar maiúsculas). */
function findBoneByName(
  scene: THREE.Object3D,
  name: string,
): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  scene.traverse((object) => {
    if (found === null && object.name.toLowerCase() === name.toLowerCase()) {
      found = object;
    }
  });
  return found;
}

/** Diagnóstico da pose de um braço (ver `poseArmsDown`). */
export type ArmPoseSideReport = {
  /** O ombro foi encontrado na cena. */
  shoulderFound: boolean;
  /** O cotovelo foi encontrado na cena. */
  elbowFound: boolean;
  /** A pose foi aplicada neste braço. */
  applied: boolean;
  /** Direção ombro→cotovelo no mundo antes da pose, arredondada a 2 casas; null quando não dá para calcular. */
  directionBefore: [number, number, number] | null;
  /** Direção ombro→cotovelo no mundo depois da pose, arredondada a 2 casas; null quando não dá para calcular. */
  directionAfter: [number, number, number] | null;
};

/** Diagnóstico da pose dos dois braços (ver `poseArmsDown`). */
export type ArmPoseReport = {
  left: ArmPoseSideReport;
  right: ArmPoseSideReport;
};

/** Arredonda uma direção para 2 casas decimais (para o relatório). */
function roundDirection(direction: THREE.Vector3): [number, number, number] {
  // O `+ 0` normaliza o `-0` do arredondamento para `0`.
  const round = (n: number): number => Math.round(n * 100) / 100 + 0;
  return [round(direction.x), round(direction.y), round(direction.z)];
}

/**
 * Direção do braço no espaço do mundo (ombro→cotovelo, normalizada);
 * null quando os dois pontos coincidem e não há direção.
 */
function armDirection(
  shoulder: THREE.Object3D,
  elbow: THREE.Object3D,
): THREE.Vector3 | null {
  const shoulderPos = new THREE.Vector3();
  const elbowPos = new THREE.Vector3();
  shoulder.getWorldPosition(shoulderPos);
  elbow.getWorldPosition(elbowPos);
  const direction = elbowPos.sub(shoulderPos);
  if (direction.lengthSq() < 1e-12) {
    return null;
  }
  return direction.normalize();
}

/**
 * Repousa um braço ao lado do corpo girando o ombro pela direção real
 * do braço no espaço do mundo: a rotação que leva a direção atual
 * (ombro→cotovelo) até a desejada — para baixo e levemente para fora,
 * com o lado igual ao da direção atual — é aplicada à orientação
 * mundial do ombro, convertida para o espaço do pai do osso
 * (`P⁻¹ · Q · P`). Assim o cálculo não depende dos eixos locais do
 * rig: no Avaturn, o eixo Z local do ombro é o de torção do braço, e
 * girar nele (a tentativa anterior, `rotation.z`) só torcia o braço no
 * próprio eixo, sem tirá-lo da horizontal. Sem ombro ou sem cotovelo,
 * registra um aviso e deixa o braço como está.
 */
function poseOneArm(
  shoulder: THREE.Object3D | null,
  elbow: THREE.Object3D | null,
  shoulderName: string,
  elbowName: string,
): ArmPoseSideReport {
  const report: ArmPoseSideReport = {
    shoulderFound: shoulder !== null,
    elbowFound: elbow !== null,
    applied: false,
    directionBefore: null,
    directionAfter: null,
  };
  if (shoulder === null) {
    console.warn(
      `[LiliAvatar] ${shoulderName} não encontrado; braço sem pose.`,
    );
    return report;
  }
  if (elbow === null) {
    console.warn(`[LiliAvatar] ${elbowName} não encontrado; braço sem pose.`);
    return report;
  }
  const direction = armDirection(shoulder, elbow);
  if (direction === null) {
    console.warn(
      `[LiliAvatar] ${shoulderName} e ${elbowName} coincidem; braço sem pose.`,
    );
    return report;
  }
  report.directionBefore = roundDirection(direction);
  const desired = new THREE.Vector3(
    Math.sign(direction.x) * ARM_DOWN_OUTWARD,
    -1,
    0,
  ).normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(
    direction,
    desired,
  );
  const parentQuat = new THREE.Quaternion();
  shoulder.parent?.getWorldQuaternion(parentQuat);
  const factor = parentQuat
    .clone()
    .invert()
    .multiply(rotation)
    .multiply(parentQuat);
  shoulder.quaternion.premultiply(factor);
  report.applied = true;
  return report;
}

/**
 * Repousa os braços ao lado do corpo, uma única vez, ao carregar o
 * modelo — antes do enquadramento. Para cada lado, localiza o ombro
 * (`LeftShoulder`/`RightShoulder`) e o cotovelo (`LeftForeArm`/
 * `RightForeArm`, cuja origem é a articulação do cotovelo) e gira o
 * ombro pela direção real do braço no espaço (ver `poseOneArm`). A
 * pose é absoluta (não incremental), então aplicar duas vezes dá o
 * mesmo resultado, e modelos sem os ombros ou sem os cotovelos passam
 * sem alteração (com um aviso no console). Retorna o diagnóstico por
 * braço — o componente registra no console — com as direções
 * ombro→cotovelo antes e depois da pose.
 */
export function poseArmsDown(scene: THREE.Object3D): ArmPoseReport {
  scene.updateMatrixWorld(true);
  const leftShoulder = findBoneByName(scene, "LeftShoulder");
  const leftElbow = findBoneByName(scene, "LeftForeArm");
  const rightShoulder = findBoneByName(scene, "RightShoulder");
  const rightElbow = findBoneByName(scene, "RightForeArm");
  const left = poseOneArm(
    leftShoulder,
    leftElbow,
    "LeftShoulder",
    "LeftForeArm",
  );
  const right = poseOneArm(
    rightShoulder,
    rightElbow,
    "RightShoulder",
    "RightForeArm",
  );
  scene.updateMatrixWorld(true);
  if (leftShoulder !== null && leftElbow !== null) {
    const after = armDirection(leftShoulder, leftElbow);
    left.directionAfter = after === null ? null : roundDirection(after);
  }
  if (rightShoulder !== null && rightElbow !== null) {
    const after = armDirection(rightShoulder, rightElbow);
    right.directionAfter = after === null ? null : roundDirection(after);
  }
  return { left, right };
}

/**
 * Enquadra o modelo: centraliza em x/z, apoia a base em y = 0 e escala
 * para a altura alvo. Cenas vazias (altura zero) não são tocadas.
 */
export function frameAvatar(scene: THREE.Object3D): void {
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y <= 0) {
    return;
  }
  const center = new THREE.Vector3();
  box.getCenter(center);
  const scale = TARGET_HEIGHT / size.y;
  scene.scale.setScalar(scale);
  scene.position.x -= center.x * scale;
  scene.position.z -= center.z * scale;
  scene.position.y -= box.min.y * scale;
}

/**
 * Aplica o peso da boca (0 a 1) no controle encontrado. No blendshape,
 * escreve o peso direto no `morphTargetInfluences`; no osso, gira a
 * mandíbula em torno de x (0,3 rad no máximo — abertura aproximada, a
 * validar no navegador real na tarefa 4.1).
 */
export function applyJaw(control: MouthControl, jaw: number): void {
  if (control.kind === "morph") {
    const influences = control.mesh.morphTargetInfluences;
    if (influences !== undefined) {
      influences[control.jawOpenIndex] = jaw;
    }
  } else if (control.kind === "bone") {
    control.jaw.rotation.x = jaw * 0.3;
  }
}

/** Aplica o peso do piscar (0 a 1) nos blendshapes de piscar, se houver. */
export function applyBlink(control: MouthControl, weight: number): void {
  if (control.kind !== "morph") {
    return;
  }
  const influences = control.mesh.morphTargetInfluences;
  if (influences === undefined) {
    return;
  }
  if (control.blinkLeftIndex !== null) {
    influences[control.blinkLeftIndex] = weight;
  }
  if (control.blinkRightIndex !== null) {
    influences[control.blinkRightIndex] = weight;
  }
}
