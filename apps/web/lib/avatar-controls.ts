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
 * Fração da altura do modelo onde fica a linha do quadril: as
 * articulações do quadril ficam perto da metade da altura num
 * humanoide, então a janela do enquadramento começa na metade.
 */
const WAIST_FRACTION = 0.5;

/**
 * Folga ao redor do enquadramento (a cabeça e o quadril não encostam
 * na borda do quadro): a meia-altura visível é a da janela
 * cintura–cabeça vezes esta margem.
 */
const FRAME_MARGIN = 1.15;

export type WaistUpFraming = {
  /** Posição da câmera, na frente do modelo e na altura da mira. */
  position: THREE.Vector3;
  /** Ponto para onde a câmera olha: o centro da região cintura–cabeça. */
  target: THREE.Vector3;
};

/**
 * Enquadramento cintura-para-cima a partir da bounding box do modelo
 * já enquadrado por `frameAvatar` (base em y = 0, altura ~1,7): a
 * janela vertical vai da linha do quadril até o topo da cabeça, com
 * folga; a distância da câmera sai dessa meia-altura e do FOV. A pose
 * dos braços não entra neste cálculo — `poseArmsDown` baixa os braços
 * antes do enquadramento, então no quadro os braços aparecem ao lado
 * do corpo, como num retrato de meio corpo. Retorna null quando a
 * caixa é vazia ou degenerada, ou o FOV é inválido, e a câmera não
 * deve ser tocada nesses casos.
 */
export function computeWaistUpFraming(
  box: THREE.Box3,
  fovDegrees: number,
): WaistUpFraming | null {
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
  const bottomY = box.min.y + WAIST_FRACTION * size.y;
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
 * Ângulo de descida dos ombros, em radianos (~77°): a partir da pose
 * em T (braços na horizontal), girar os ombros por este ângulo deixa
 * os braços ao lado do corpo, levemente afastados — uma postura de
 * repouso natural, não colados ao tronco.
 */
const SHOULDER_DOWN_ANGLE = 1.35;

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

/**
 * Repousa os braços ao lado do corpo, uma única vez, ao carregar o
 * modelo — antes do enquadramento. Gira os ombros em torno do eixo Z
 * com sinais opostos (`LeftShoulder` −1,35 rad, `RightShoulder`
 * +1,35 rad), partindo da pose em T.
 *
 * Pressuposto: o modelo olha para +Z e o eixo Z local dos ombros está
 * alinhado ao Z do modelo, de modo que girar em torno de Z baixa os
 * braços. Se a orientação local dos ossos for outra, o sinal pode
 * estar invertido e os braços subirem em vez de descerem — só a
 * verificação visual no navegador real confirma; nesse caso o conserto
 * é inverter os sinais (ver decisão 12 do `design.md`). A pose é
 * absoluta (não incremental), então aplicar duas vezes dá o mesmo
 * resultado, e modelos sem os ombros passam sem alteração.
 */
export function poseArmsDown(scene: THREE.Object3D): void {
  const left = findBoneByName(scene, "LeftShoulder");
  if (left !== null) {
    left.rotation.z = -SHOULDER_DOWN_ANGLE;
  }
  const right = findBoneByName(scene, "RightShoulder");
  if (right !== null) {
    right.rotation.z = SHOULDER_DOWN_ANGLE;
  }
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
