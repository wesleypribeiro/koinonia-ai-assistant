"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as THREE from "three";
import {
  applyBaseSmile,
  applyBlink,
  applyJaw,
  AVATAR_CAMERA_FOV,
  computeHeadshotFraming,
  findHeadBone,
  findMouthControl,
  frameAvatar,
  poseArmsDown,
  type MouthControl,
} from "@/lib/avatar-controls";
import { getAvatarModelUrl, loadAvatarModel } from "@/lib/avatar-loader";
import {
  computeIdleMotion,
  levelToJawOpen,
  smoothJawOpen,
} from "@/lib/avatar-motion";
import type { OrbState } from "./AudioOrb";

/**
 * Avatar 3D da Lili (change avatar-lili): substitui a esfera no console
 * quando o modelo `.glb` está disponível. O modelo é gerado por Wesley
 * no Avaturn (plano Basic gratuito) e fica em
 * `apps/web/public/avatar/lili.glb`, fora do repo público. Quando o
 * modelo falta ou falha ao carregar, o componente avisa por
 * `onLoadError` e o console volta para a esfera — sem erro na tela e
 * sem quebrar a conversa.
 *
 * A boca segue o nível de áudio por amplitude (blendshape `jawOpen` ou
 * osso da mandíbula; sem morfologia de boca quando o modelo não traz
 * nenhum dos dois). O movimento idle (respiração, piscar, cabeça) é
 * procedural. Com `prefers-reduced-motion`, o avatar fica estático.
 *
 * O enquadramento é um close-up (cabeça + pescoço + linha dos
 * ombros, corte na clavícula): a câmera mira o centro da janela
 * clavícula–cabeça e a distância vem só da janela vertical (ver
 * `computeHeadshotFraming`) — os ombros são cortados nas laterais do
 * quadro, como num retrato, e o peito e os braços ficam fora dele. Os
 * braços são baixados ao lado do corpo ao carregar o modelo
 * (`poseArmsDown` gira os ombros pela direção real do braço no
 * espaço do mundo, sem assumir os eixos locais do rig), mesmo fora
 * do quadro. Um sorriso bem exagerado e constante (`mouthSmile`, 0,8)
 * é a expressão de repouso do rosto — e permanece durante a fala,
 * porque o loop por quadro só escreve nos índices de `jawOpen` e de
 * piscar, nunca no do sorriso.
 *
 * A renderização real só pode ser validada num navegador com WebGL
 * (tarefa 4.1); em jsdom, os testes usam o loader e o Canvas falsos.
 */

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Avatar da Lili — em espera",
  listening: "Avatar da Lili — ouvindo",
  processing: "Avatar da Lili — processando",
  speaking: "Avatar da Lili — falando",
};

/** Arredonda para 2 casas decimais (para os logs de diagnóstico). */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Libera as geometrias e os materiais do modelo carregado. */
function disposeModel(model: GLTF): void {
  model.scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh !== true) {
      return;
    }
    mesh.geometry?.dispose();
    const material = mesh.material as
      THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((item) => item.dispose());
    } else {
      material?.dispose();
    }
  });
}

function AvatarScene({
  gltf,
  state,
  getLevel,
  reducedMotion,
}: {
  gltf: GLTF;
  state: OrbState;
  getLevel: () => number;
  reducedMotion: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const groupRef = useRef<THREE.Group | null>(null);
  const controlRef = useRef<MouthControl | null>(null);
  const headRef = useRef<THREE.Object3D | null>(null);
  const jawRef = useRef(0);

  // Repousa os braços ao lado do corpo, enquadra o modelo em
  // close-up (cabeça + pescoço + linha dos ombros, corte na
  // clavícula), aplica o sorriso base e descobre os controles de
  // animação, uma vez por modelo. A pose vem antes do enquadramento.
  // A câmera é posicionada a partir da bounding box real; sem
  // enquadramento válido, fica a posição padrão do `<Canvas>` e o
  // modelo aparece inteiro.
  useEffect(() => {
    const arms = poseArmsDown(gltf.scene);
    // Diagnóstico imediato no console: mostra se cada braço foi
    // encontrado e aplicado e a direção do braço antes/depois da pose
    // — o próximo teste no navegador diz aqui se a pose pegou.
    console.info("[LiliAvatar] braços:", {
      esquerdo: arms.left.applied,
      direito: arms.right.applied,
      direçãoAntes: {
        esquerdo: arms.left.directionBefore,
        direito: arms.right.directionBefore,
      },
      direçãoDepois: {
        esquerdo: arms.left.directionAfter,
        direito: arms.right.directionAfter,
      },
    });
    frameAvatar(gltf.scene);
    const framing = computeHeadshotFraming(
      new THREE.Box3().setFromObject(gltf.scene),
      AVATAR_CAMERA_FOV,
    );
    if (framing !== null) {
      camera.position.set(
        framing.position.x,
        framing.position.y,
        framing.position.z,
      );
      camera.lookAt(framing.target);
      // Diagnóstico imediato no console: distância, fundo da janela
      // e mira usados no enquadramento — o próximo teste no navegador
      // mostra aqui se o close-up cortou na clavícula de verdade.
      console.info("[LiliAvatar] enquadramento:", {
        distância: round2(framing.distance),
        fundoJanela: round2(framing.bottomY),
        miraY: round2(framing.target.y),
      });
    }
    const control = findMouthControl(gltf.scene);
    controlRef.current = control;
    // Diagnóstico imediato no console: o próximo teste no navegador
    // mostra aqui se a boca é por blendshape, por osso ou inexistente.
    console.info("[LiliAvatar] controle de boca:", control.kind);
    const smile = applyBaseSmile(gltf.scene, control);
    // Diagnóstico imediato no console: mostra o peso do sorriso base
    // aplicado ao carregar o modelo — 0 quando o modelo não traz o
    // morph de sorriso.
    console.info("[LiliAvatar] sorriso base:", smile);
    headRef.current = findHeadBone(gltf.scene);
  }, [gltf, camera]);

  useFrame(() => {
    const group = groupRef.current;
    if (group === null) {
      return;
    }
    const motion = computeIdleMotion(performance.now(), reducedMotion);
    const jawTarget =
      state === "speaking" ? levelToJawOpen(getLevel(), reducedMotion) : 0;
    jawRef.current = smoothJawOpen(jawRef.current, jawTarget);
    const control = controlRef.current;
    if (control !== null) {
      applyJaw(control, jawRef.current);
      applyBlink(control, motion.blink);
    }
    group.position.y = motion.breath;
    const head = headRef.current;
    if (head !== null) {
      head.rotation.y = motion.yaw;
      head.rotation.x = motion.pitch;
    } else {
      group.rotation.y = motion.yaw;
      group.rotation.x = motion.pitch;
    }
  });

  return (
    <>
      <group ref={groupRef}>
        <primitive object={gltf.scene} />
      </group>
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 3, 4]} intensity={1.2} />
      <directionalLight
        position={[-2, 1, -2]}
        intensity={0.4}
        color="#22d3ee"
      />
    </>
  );
}

export default function LiliAvatar({
  state,
  getLevel,
  onLoadError,
}: {
  state: OrbState;
  getLevel: () => number;
  onLoadError?: () => void;
}) {
  const [model, setModel] = useState<GLTF | null>(null);
  const [failed, setFailed] = useState(false);
  // `prefers-reduced-motion` não afeta o JSX (só o loop de animação),
  // então pode ser lido na inicialização sem risco de hidratação.
  const [reducedMotion] = useState(() => prefersReducedMotion());
  const onLoadErrorRef = useRef(onLoadError);

  useEffect(() => {
    onLoadErrorRef.current = onLoadError;
  });

  useEffect(() => {
    let alive = true;
    loadAvatarModel(getAvatarModelUrl())
      .then((gltf) => {
        if (alive) {
          setModel(gltf);
        }
      })
      .catch(() => {
        if (!alive) {
          return;
        }
        setFailed(true);
        onLoadErrorRef.current?.();
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (model === null) {
      return;
    }
    return () => disposeModel(model);
  }, [model]);

  if (failed) {
    return null;
  }

  return (
    <div
      role="img"
      aria-label={STATE_LABEL[state]}
      data-state={state}
      className="relative flex h-60 w-60 items-center justify-center sm:h-[min(30rem,44dvh)] sm:w-[min(30rem,44dvh)]"
    >
      {model !== null && (
        <div aria-hidden="true" className="h-full w-full">
          {/*
            Posição padrão da câmera para o modelo padrão (altura 1,7,
            base em y = 0): mira (1,394 + 1,7) / 2 = 1,55 e distância
            0,19 / tan(17,5°) ≈ 0,61 — os mesmos valores que
            `computeHeadshotFraming` calcula da bounding box real
            assim que o modelo carrega (o efeito em `AvatarScene`
            recalcula).
          */}
          <Canvas
            dpr={[1, 2]}
            gl={{ antialias: true, alpha: true }}
            camera={{ position: [0, 1.55, 0.61], fov: AVATAR_CAMERA_FOV }}
          >
            <AvatarScene
              gltf={model}
              state={state}
              getLevel={getLevel}
              reducedMotion={reducedMotion}
            />
          </Canvas>
        </div>
      )}
    </div>
  );
}
