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
 * Fração da altura do modelo onde fica a base do close-up: o corte
 * fica na clavícula (a linha dos ombros fica perto de 0,85×altura e a
 * dos seios perto de 0,75×altura) — então a janela vai daqui até o
 * topo da cabeça, com cabeça + pescoço + linha dos ombros e sem
 * peito nem braços no quadro. A base é o ponto de partida da janela
 * vertical e, como a distância vem só dela (ver
 * `computeHeadshotFraming`), o fundo do quadro é a própria base da
 * janela vezes a margem — não desce mais para o alto do peito, como
 * no enquadramento cabeça-e-ombros (decisão 15 do `design.md`,
 * abandonado pela decisão 16). A fração é 0,82 (não 0,80): é ela que
 * produz os valores esperados no console — fundo ~1,36, distância
 * ~0,61, mira ~1,55 — porque o fundo visível é mira menos
 * meia-altura com margem, não a base da janela; com 0,80 o fundo
 * ficaria em ~1,32 e a distância em ~0,67 (decisão 17).
 */
const HEADSHOT_FRACTION = 0.82;

/**
 * Folga ao redor do enquadramento (a cabeça não encosta no topo do
 * quadro): a meia-dimensão visível é a da janela vezes esta margem. A
 * janela vertical é estreita (meia-janela 0,153), então a respiração
 * do idle (±0,01 na vertical) pesa pouco: o valor mínimo é 1,07 —
 * (0,153 + 0,01) / 0,153 — para a cabeça não cortar no pico da
 * respiração (topo 1,71). Com 1,25 o teto visível fica em ~1,74 (a
 * folga é de ~0,03 no pico; o topo da caixa inclui o cabelo, então
 * a coroa real tem mais folga) e o fundo em ~1,36 — a linha dos
 * ombros (~1,45) fica visível perto da base mesmo no vale da
 * respiração (~1,44), e o fundo desceu o suficiente para entrar um
 * pedaço do ombro no quadro (decisão 17), sem chegar perto da linha
 * dos seios (~1,275).
 */
const FRAME_MARGIN = 1.25;

export type HeadshotFraming = {
  /** Posição da câmera, na frente do modelo e na altura da mira. */
  position: THREE.Vector3;
  /** Ponto para onde a câmera olha: o centro da região clavícula–cabeça. */
  target: THREE.Vector3;
  /** Distância da câmera ao alvo (para o log de diagnóstico). */
  distance: number;
  /** Fundo visível do quadro (mira menos a meia-altura visível). */
  bottomY: number;
};

/**
 * Enquadramento de close-up a partir da bounding box do modelo já
 * enquadrado por `frameAvatar` (base em y = 0, altura ~1,7): a janela
 * vertical vai da clavícula até o topo da cabeça, com folga — cabeça
 * + pescoço + linha dos ombros, sem peito nem braços no quadro. A
 * distância da câmera vem SÓ da janela vertical: num retrato os
 * ombros são cortados nas laterais do quadro, e isso é o
 * comportamento esperado — não há termo horizontal de largura dos
 * ombros no cálculo. Por isso o enquadramento cabeça-e-ombros
 * (decisão 15) foi abandonado: no quadro quadrado, ombros totalmente
 * visíveis obrigam uma janela vertical de ~0,55 cujo fundo (~1,25)
 * sempre inclui a parte de cima do peito, e os braços ficam cortados
 * na borda — o pior dos dois mundos (decisão 16 do `design.md`).
 *
 * No modelo padrão a janela visível é [~1,36, ~1,74] (mira 1,55,
 * distância ~0,61) e a cabeça ocupa ~55% da altura do quadro. NÃO
 * se usa `box.size.x` aqui: a caixa inclui os braços em pose T (o
 * `Box3.setFromObject` não considera a pose dos ossos) e é larga
 * demais para os ombros. A pose dos braços não entra neste cálculo —
 * `poseArmsDown` baixa os braços antes do enquadramento, mas eles
 * ficam fora do quadro. Retorna null quando a caixa é vazia ou
 * degenerada, ou o FOV é inválido, e a câmera não deve ser tocada
 * nesses casos.
 */
export function computeHeadshotFraming(
  box: THREE.Box3,
  fovDegrees: number,
): HeadshotFraming | null {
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
  const bottomY = box.min.y + HEADSHOT_FRACTION * size.y;
  const topY = box.max.y;
  const aimY = (bottomY + topY) / 2;
  const halfVisible = ((topY - bottomY) / 2) * FRAME_MARGIN;
  const distance =
    halfVisible / Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2);
  return {
    position: new THREE.Vector3(center.x, aimY, center.z + distance),
    target: new THREE.Vector3(center.x, aimY, center.z),
    distance,
    bottomY: aimY - halfVisible,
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

/** Nomes aceitos para o sorriso, já normalizados (ver `normalizeMorphName`). */
const SMILE_MORPH_NAMES = ["mouthsmile"];
const SMILE_LEFT_NAMES = ["mouthsmileleft"];
const SMILE_RIGHT_NAMES = ["mouthsmileright"];

/**
 * Peso do sorriso base (expressão de repouso): 0,8. No ARKit, 1,0 é
 * um sorrisão de boca aberta; 0,55 era um sorriso visível de boca
 * fechada, mas o Wesley achou que ela "não está sorrindo quase
 * nada" no print do `c4f66fe` e pediu um sorriso bem exagerado,
 * inclusive falando (decisão 17) — então o peso sobe para 0,8. A
 * ressalva da decisão 15 continua valendo e agora é o comportamento
 * esperado do pedido: acima de ~0,5 o sorriso ARKit pode começar a
 * abrir a boca e mostrar os dentes — a verificação 4.1 no navegador
 * real confirma se 0,8 fica bom; se abrir a boca demais ou virar
 * careta, o peso volta para baixo. É um peso estático, escrito uma
 * única vez ao carregar o modelo: não compete com a boca (`jawOpen`)
 * nem com o piscar, que escrevem em índices de morph diferentes no
 * mesmo mesh — e o loop por quadro (`useFrame`) nunca toca o índice
 * do `mouthSmile`, então o sorriso permanece durante a fala: a boca
 * abre com o `jawOpen` e os cantos continuam levantados. Se ficar
 * forte ou fraco demais no navegador real, o ajuste é só este valor.
 */
export const BASE_SMILE_WEIGHT = 0.8;

/**
 * Escreve o sorriso base numa lista de meshes (simétrico primeiro, em
 * qualquer mesh; sem ele, os laterais em todos os meshes) e retorna o
 * peso aplicado (0 quando nenhum mesh traz morph de sorriso).
 */
function applySmileToMeshes(meshes: THREE.Mesh[]): number {
  for (const mesh of meshes) {
    const influences = mesh.morphTargetInfluences;
    if (influences === undefined) {
      continue;
    }
    const index = morphIndex(mesh, SMILE_MORPH_NAMES);
    if (index === null) {
      continue;
    }
    influences[index] = BASE_SMILE_WEIGHT;
    return BASE_SMILE_WEIGHT;
  }
  let applied = 0;
  for (const mesh of meshes) {
    const influences = mesh.morphTargetInfluences;
    if (influences === undefined) {
      continue;
    }
    const left = morphIndex(mesh, SMILE_LEFT_NAMES);
    if (left !== null) {
      influences[left] = BASE_SMILE_WEIGHT;
      applied = BASE_SMILE_WEIGHT;
    }
    const right = morphIndex(mesh, SMILE_RIGHT_NAMES);
    if (right !== null) {
      influences[right] = BASE_SMILE_WEIGHT;
      applied = BASE_SMILE_WEIGHT;
    }
  }
  return applied;
}

/**
 * Aplica o sorriso base no modelo e retorna o peso aplicado (0 quando
 * o modelo não traz nenhum morph de sorriso — degradação graciosa, sem
 * quebrar). O sorriso vai no rosto visível: prefere o mesh do controle
 * de boca (`control`, quando é blendshape) e só usa a busca na cena
 * inteira como fallback — o sorriso pode estar em outro mesh que o
 * `jawOpen` (ex.: olhos). Prefere o `mouthSmile` simétrico; sem ele,
 * usa os laterais `mouthSmileLeft`/`mouthSmileRight` (os dois, quando
 * existirem). A aplicação é idempotente: escrever o mesmo peso duas
 * vezes dá o mesmo resultado.
 */
export function applyBaseSmile(
  scene: THREE.Object3D,
  control?: MouthControl,
): number {
  if (control !== undefined && control.kind === "morph") {
    const applied = applySmileToMeshes([control.mesh]);
    if (applied > 0) {
      return applied;
    }
  }
  const meshes: THREE.Mesh[] = [];
  scene.traverse((object) => {
    if (
      (object as THREE.Mesh).isMesh === true &&
      (object as THREE.Mesh).morphTargetDictionary !== undefined
    ) {
      meshes.push(object as THREE.Mesh);
    }
  });
  return applySmileToMeshes(meshes);
}
