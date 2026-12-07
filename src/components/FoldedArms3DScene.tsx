import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Multi-part matte low-poly clay figure standing firm with arms folded ("I'm not taking this").
 * Warm brown clay skin tone, crisp flat-shaded facets, zero chrome/gloss/neon.
 */
const FoldedArmsClayFigure: React.FC<{ pointerRef: React.MutableRefObject<{ x: number; y: number }> }> = ({
  pointerRef,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const materials = useMemo(() => {
    const skin = new THREE.MeshStandardMaterial({
      color: '#734429', // Warm rich brown matte clay skin tone
      roughness: 0.9,
      metalness: 0.0,
      flatShading: true,
    });
    const skinShadow = new THREE.MeshStandardMaterial({
      color: '#5C341E',
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    });
    const hair = new THREE.MeshStandardMaterial({
      color: '#191614',
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    });
    const shirt = new THREE.MeshStandardMaterial({
      color: '#F7F3EA', // Crisp off-white paper work shirt
      roughness: 0.84,
      metalness: 0.0,
      flatShading: true,
    });
    const collarTrim = new THREE.MeshStandardMaterial({
      color: '#FFC20E', // Danfo yellow collar/pocket trim
      roughness: 0.78,
      metalness: 0.0,
      flatShading: true,
    });
    const trouser = new THREE.MeshStandardMaterial({
      color: '#161614',
      roughness: 0.88,
      metalness: 0.0,
      flatShading: true,
    });
    const plinth = new THREE.MeshStandardMaterial({
      color: '#006B40',
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    return { skin, skinShadow, hair, shirt, collarTrim, trouser, plinth };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const root = rootRef.current;
    const head = headRef.current;
    if (!root) return;

    // Gentle breathing idle motion + subtle pointer/tilt reaction
    const targetRotY = pointerRef.current.x * 0.28 + Math.sin(t * 0.7) * 0.05;
    const targetRotX = pointerRef.current.y * 0.09;
    root.rotation.y = THREE.MathUtils.damp(root.rotation.y, targetRotY, 4.5, dt);
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, targetRotX, 4.5, dt);
    root.position.y = -1.25 + Math.sin(t * 1.4) * 0.035;

    if (head) {
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, pointerRef.current.x * 0.14, 5, dt);
      head.rotation.z = THREE.MathUtils.damp(head.rotation.z, -pointerRef.current.x * 0.04, 5, dt);
    }
  });

  return (
    <group ref={rootRef} position={[0, -1.25, 0]}>
      {/* Grounded Matte Clay Pedestal */}
      <mesh position={[0, 0.08, 0]} material={materials.plinth} receiveShadow>
        <cylinderGeometry args={[1.18, 1.28, 0.16, 10]} />
      </mesh>

      {/* Lower Torso / Waist */}
      <mesh position={[0, 0.42, 0]} material={materials.trouser} castShadow>
        <cylinderGeometry args={[0.56, 0.62, 0.56, 8]} />
      </mesh>

      {/* Upper Torso / Broad Firm Shoulders (Work Shirt) */}
      <mesh position={[0, 1.18, 0]} material={materials.shirt} castShadow>
        <cylinderGeometry args={[0.72, 0.54, 1.05, 8]} />
      </mesh>

      {/* Danfo Yellow Collar Trim */}
      <mesh position={[0, 1.71, 0.02]} material={materials.collarTrim} castShadow>
        <cylinderGeometry args={[0.32, 0.42, 0.14, 8]} />
      </mesh>

      {/* Left & Right Shoulder Caps */}
      <mesh position={[-0.74, 1.5, 0.02]} material={materials.shirt} castShadow>
        <dodecahedronGeometry args={[0.25, 0]} />
      </mesh>
      <mesh position={[0.74, 1.5, 0.02]} material={materials.shirt} castShadow>
        <dodecahedronGeometry args={[0.25, 0]} />
      </mesh>

      {/* Left Upper Arm angled forward into crossed stance */}
      <mesh
        position={[-0.72, 1.16, 0.24]}
        rotation={[0.42, 0.12, -0.22]}
        material={materials.skin}
        castShadow
      >
        <cylinderGeometry args={[0.16, 0.14, 0.66, 7]} />
      </mesh>

      {/* Right Upper Arm angled forward into crossed stance */}
      <mesh
        position={[0.72, 1.16, 0.24]}
        rotation={[0.42, -0.12, 0.22]}
        material={materials.skin}
        castShadow
      >
        <cylinderGeometry args={[0.16, 0.14, 0.66, 7]} />
      </mesh>

      {/* Crossed Forearm (Right over Left — unmistakable folded-arms posture) */}
      <mesh
        position={[0.04, 1.01, 0.56]}
        rotation={[0.05, 0.08, 1.46]}
        material={materials.skin}
        castShadow
      >
        <cylinderGeometry args={[0.15, 0.13, 1.12, 7]} />
      </mesh>

      {/* Crossed Forearm (Left tucked underneath) */}
      <mesh
        position={[-0.04, 0.87, 0.48]}
        rotation={[-0.06, -0.1, -1.48]}
        material={materials.skinShadow}
        castShadow
      >
        <cylinderGeometry args={[0.145, 0.125, 1.06, 7]} />
      </mesh>

      {/* Firm Clenched / Tucked Hands on opposite arms */}
      <mesh position={[-0.56, 1.06, 0.48]} material={materials.skin} castShadow>
        <dodecahedronGeometry args={[0.14, 0]} />
      </mesh>
      <mesh position={[0.56, 0.86, 0.45]} material={materials.skinShadow} castShadow>
        <dodecahedronGeometry args={[0.13, 0]} />
      </mesh>

      {/* Neck */}
      <mesh position={[0, 1.84, 0]} material={materials.skinShadow} castShadow>
        <cylinderGeometry args={[0.2, 0.23, 0.26, 7]} />
      </mesh>

      {/* Head Group — Firm resolute expression */}
      <group ref={headRef} position={[0, 2.24, 0.02]}>
        {/* Sculpted Low-Poly Clay Head */}
        <mesh material={materials.skin} castShadow>
          <dodecahedronGeometry args={[0.41, 1]} />
        </mesh>

        {/* High-top / Natural Fade Hair Crown */}
        <mesh position={[0, 0.19, -0.04]} material={materials.hair} castShadow>
          <cylinderGeometry args={[0.37, 0.41, 0.3, 9]} />
        </mesh>

        {/* Ears */}
        <mesh position={[-0.4, -0.02, -0.02]} material={materials.skinShadow}>
          <dodecahedronGeometry args={[0.085, 0]} />
        </mesh>
        <mesh position={[0.4, -0.02, -0.02]} material={materials.skinShadow}>
          <dodecahedronGeometry args={[0.085, 0]} />
        </mesh>

        {/* Determined Brow Ridge ("Not taking this") */}
        <mesh position={[-0.14, 0.08, 0.36]} rotation={[0, 0, -0.14]} material={materials.hair}>
          <boxGeometry args={[0.16, 0.045, 0.05]} />
        </mesh>
        <mesh position={[0.14, 0.08, 0.36]} rotation={[0, 0, 0.14]} material={materials.hair}>
          <boxGeometry args={[0.16, 0.045, 0.05]} />
        </mesh>

        {/* Eyes */}
        <mesh position={[-0.14, 0.01, 0.36]} material={materials.hair}>
          <boxGeometry args={[0.06, 0.045, 0.04]} />
        </mesh>
        <mesh position={[0.14, 0.01, 0.36]} material={materials.hair}>
          <boxGeometry args={[0.06, 0.045, 0.04]} />
        </mesh>

        {/* Nose */}
        <mesh position={[0, -0.04, 0.39]} material={materials.skinShadow}>
          <coneGeometry args={[0.065, 0.12, 5]} />
        </mesh>

        {/* Firm Closed Mouth */}
        <mesh position={[0, -0.17, 0.36]} material={materials.hair}>
          <boxGeometry args={[0.17, 0.032, 0.04]} />
        </mesh>
      </group>
    </group>
  );
};

interface FoldedArms3DSceneProps {
  onContextError: () => void;
}

const FoldedArms3DScene: React.FC<FoldedArms3DSceneProps> = ({ onContextError }) => {
  const pointerRef = useRef({ x: 0, y: 0 });
  const [isSoftGl] = useState(() => detectSoftwareGl());

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
    pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
  };

  const handlePointerLeave = () => {
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="h-full w-full relative"
    >
      <Canvas
        dpr={isSoftGl ? 1 : [1, 1.75]}
        shadows={!isSoftGl}
        camera={{ position: [0, 0.35, 4.35], fov: 36 }}
        gl={{
          antialias: !isSoftGl,
          alpha: true,
          powerPreference: 'default',
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            onContextError();
          });
        }}
      >
        {/* Warm Key + Cool Sky Fill + Subtle Rim — calibrated for matte clay */}
        <hemisphereLight args={['#FFF8E7', '#1F3A2B', 1.15]} />
        <directionalLight
          position={[3.5, 4.5, 4]}
          intensity={1.55}
          color="#FFF3D6"
          castShadow={!isSoftGl}
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-3.2, 2.2, -2.5]} intensity={0.75} color="#FFC20E" />
        <FoldedArmsClayFigure pointerRef={pointerRef} />
      </Canvas>
    </div>
  );
};

export default FoldedArms3DScene;
