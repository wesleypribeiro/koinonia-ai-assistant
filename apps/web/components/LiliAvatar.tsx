"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type * as THREE from "three";
import {
  applyBlink,
  applyJaw,
  findHeadBone,
  findMouthControl,
  frameAvatar,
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
 * A renderização real só pode ser validada num navegador com WebGL
 * (tarefa 4.1); em jsdom, os testes usam o loader e o Canvas falsos.
 */

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Avatar da Lili — em espera",
  listening: "Avatar da Lili — ouvindo",
  processing: "Avatar da Lili — processando",
  speaking: "Avatar da Lili — falando",
};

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

  // Enquadra o modelo e descobre os controles de animação, uma vez por modelo.
  useEffect(() => {
    frameAvatar(gltf.scene);
    const control = findMouthControl(gltf.scene);
    controlRef.current = control;
    // Diagnóstico imediato no console: o próximo teste no navegador
    // mostra aqui se a boca é por blendshape, por osso ou inexistente.
    console.info("[LiliAvatar] controle de boca:", control.kind);
    headRef.current = findHeadBone(gltf.scene);
  }, [gltf]);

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

  // A câmera mira o centro do modelo (altura ~1,05) e é fixa.
  useEffect(() => {
    camera.position.set(0, 1.25, 3.2);
    camera.lookAt(0, 1.05, 0);
  }, [camera]);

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
      className="relative flex h-60 w-60 items-center justify-center sm:h-80 sm:w-80"
    >
      {model !== null && (
        <div aria-hidden="true" className="h-full w-full">
          <Canvas
            dpr={[1, 2]}
            gl={{ antialias: true, alpha: true }}
            camera={{ position: [0, 1.25, 3.2], fov: 35 }}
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
