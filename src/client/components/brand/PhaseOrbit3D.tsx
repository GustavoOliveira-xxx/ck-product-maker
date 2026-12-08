import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

export interface OrbitPhase {
  id: string;
  number: number;
  title: string;
  value: number;
}

function Node({ phase, angle, radius, current, onSelect, reduced }: { phase: OrbitPhase; angle: number; radius: number; current: boolean; onSelect: (id: string) => void; reduced: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  const done = phase.value >= 100;
  const color = done ? "#fccf02" : phase.value > 0 ? "#b210d6" : "#4a3a5c";
  const size = 0.09 + (phase.value / 100) * 0.07 + (current ? 0.03 : 0);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ref.current) ref.current.scale.setScalar((hover ? 1.35 : 1) * (current && !reduced ? 1 + Math.sin(t * 3) * 0.08 : 1));
    if (halo.current) {
      const m = halo.current.material as THREE.MeshBasicMaterial;
      m.opacity = current ? 0.25 + (reduced ? 0 : Math.sin(t * 3) * 0.1) : done ? 0.18 : 0.06;
    }
  });
  const pos: [number, number, number] = [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.42, Math.sin(angle) * radius * 0.5];
  return (
    <group position={pos}>
      <mesh ref={halo}>
        <sphereGeometry args={[size * 2.3, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.1} depthWrite={false} />
      </mesh>
      <mesh ref={ref} onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(phase.id); }} onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
        <icosahedronGeometry args={[size, 2]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={done ? 0.6 : phase.value > 0 ? 0.35 : 0.05} roughness={0.3} metalness={done ? 0.6 : 0.2} />
      </mesh>
    </group>
  );
}

function Scene({ phases, currentId, onSelect, reduced }: { phases: OrbitPhase[]; currentId: string; onSelect: (id: string) => void; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const radius = 1.45;
  const ringPoints = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.42, Math.sin(a) * radius * 0.5));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);
  const progress = phases.reduce((a, p) => a + p.value, 0) / Math.max(1, phases.length);
  useFrame((_, dt) => {
    if (group.current && !reduced) group.current.rotation.y += dt * 0.08;
  });
  return (
    <group ref={group} rotation={[0.25, 0, 0]}>
      <lineLoop geometry={ringPoints}>
        <lineBasicMaterial color="#dc9df4" transparent opacity={0.28} />
      </lineLoop>
      <mesh>
        <icosahedronGeometry args={[0.32 + progress / 400, 3]} />
        <meshStandardMaterial color="#a308c8" emissive="#640187" emissiveIntensity={0.8} roughness={0.25} metalness={0.3} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.62 + progress / 300, 32, 32]} />
        <meshBasicMaterial color="#b210d6" transparent opacity={0.08} depthWrite={false} />
      </mesh>
      {phases.map((p, i) => (
        <Node key={p.id} phase={p} angle={(i / phases.length) * Math.PI * 2 - Math.PI / 2} radius={radius} current={p.id === currentId} onSelect={onSelect} reduced={reduced} />
      ))}
    </group>
  );
}

export default function PhaseOrbit3D({ phases, currentId, onSelect, reduced = false, className }: { phases: OrbitPhase[]; currentId: string; onSelect: (id: string) => void; reduced?: boolean; className?: string }) {
  return (
    <div className={className} role="img" aria-label="Órbita das 10 fases do CK Product Engineering Framework. Clique em uma fase para abrir a seção correspondente.">
      <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.4, 4.2], fov: 42 }} gl={{ antialias: true, alpha: true }} frameloop={reduced ? "demand" : "always"}>
        <ambientLight intensity={0.5} />
        <pointLight position={[0, 0, 0]} intensity={3} color="#c77dff" distance={5} />
        <directionalLight position={[3, 4, 5]} intensity={1.3} color="#fff3d6" />
        <Scene phases={phases} currentId={currentId} onSelect={onSelect} reduced={reduced} />
      </Canvas>
    </div>
  );
}
