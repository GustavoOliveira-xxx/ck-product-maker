import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { publicUrl } from "../../lib/api";

interface EmblemData {
  v: string;
  i: string;
  paleta: number[][];
  partes: string[];
  pivos: Record<string, number>;
}

const SPREAD = [-0.62, -0.34, -0.12, 0.1, 0.16, 0.22, 0.02, 0.3, 0.56, 0.8, 0.8, 0.92];

let dataPromise: Promise<EmblemData> | null = null;

function loadData() {
  if (!dataPromise) dataPromise = fetch(publicUrl("brand/ck-emblema.json")).then((r) => {
    if (!r.ok) throw new Error("emblema indisponível");
    return r.json();
  });
  return dataPromise;
}

function bytes(b64: string) {
  const s = atob(b64);
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
}

function buildGeometry(d: EmblemData) {
  const raw = bytes(d.v);
  const count = raw.byteLength / 12;
  const i16 = new Int16Array(raw.buffer, 0, raw.byteLength / 2);
  const i8 = new Int8Array(raw.buffer);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const part = new Float32Array(count);
  const glow = new Float32Array(count);
  const pal = d.paleta.map((c) => c.map((x) => Math.pow(x, 2.2)));
  for (let k = 0; k < count; k++) {
    pos[k * 3] = i16[k * 6] / 32767;
    pos[k * 3 + 1] = i16[k * 6 + 1] / 32767;
    pos[k * 3 + 2] = i16[k * 6 + 2] / 32767;
    const ao = raw[k * 12 + 6] / 255;
    part[k] = raw[k * 12 + 7];
    nor[k * 3] = i8[k * 12 + 8] / 127;
    nor[k * 3 + 1] = i8[k * 12 + 9] / 127;
    nor[k * 3 + 2] = i8[k * 12 + 10] / 127;
    const mat = raw[k * 12 + 11];
    const c = pal[mat] ?? [1, 1, 1];
    const shade = 0.55 + 0.45 * ao;
    col[k * 3] = c[0] * shade;
    col[k * 3 + 1] = c[1] * shade;
    col[k * 3 + 2] = c[2] * shade;
    glow[k] = mat >= 7 && mat <= 10 ? 1 : mat === 11 ? 2 : 0;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("part", new THREE.BufferAttribute(part, 1));
  geo.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i).buffer), 1));
  geo.computeBoundingSphere();
  return geo;
}

function Emblem({ data, explode, interactive, reduced }: { data: EmblemData; explode: number; interactive: boolean; reduced: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => buildGeometry(data), [data]);
  const uniforms = useMemo(() => ({ uExplode: { value: 0 }, uSpread: { value: SPREAD }, uTime: { value: 0 } }), []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.18 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float part;\nattribute float glow;\nuniform float uExplode;\nuniform float uSpread[12];\nvarying float vGlow;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nint pi = int(part + 0.5);\nfor (int q = 0; q < 12; q++) { if (q == pi) transformed.z += uSpread[q] * uExplode; }\nvGlow = glow;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vGlow;\nuniform float uTime;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (vGlow > 1.5) totalEmissiveRadiance += diffuseColor.rgb * 0.9;\nelse if (vGlow > 0.5) totalEmissiveRadiance += diffuseColor.rgb * (0.18 + 0.06 * sin(uTime * 1.6));");
    };
    return m;
  }, [uniforms]);
  const target = useRef({ x: 0, y: 0 });
  const t0 = useRef(performance.now());

  useEffect(() => {
    if (!interactive) return;
    const on = (e: PointerEvent) => {
      target.current.x = (e.clientX / window.innerWidth - 0.5) * 0.7;
      target.current.y = (e.clientY / window.innerHeight - 0.5) * 0.45;
    };
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, [interactive]);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const t = (performance.now() - t0.current) / 1000;
    uniforms.uTime.value = t;
    const intro = reduced ? 1 : Math.min(1, t / 1.6);
    const ease = 1 - Math.pow(1 - intro, 3);
    uniforms.uExplode.value += ((explode + (1 - ease) * 1.4) - uniforms.uExplode.value) * Math.min(1, dt * 5);
    const idle = reduced ? 0 : Math.sin(t * 0.6) * 0.12;
    m.rotation.y += (target.current.x + idle - m.rotation.y) * Math.min(1, dt * 3);
    m.rotation.x += (target.current.y - m.rotation.x) * Math.min(1, dt * 3);
    m.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.035;
    m.scale.setScalar(0.6 + 0.4 * ease);
  });

  return <mesh ref={mesh} geometry={geometry} material={material} />;
}

export default function Emblem3D({ className, interactive = true, reduced = false }: { className?: string; interactive?: boolean; reduced?: boolean }) {
  const [data, setData] = useState<EmblemData | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    loadData().then(setData).catch(() => setFailed(true));
  }, []);
  if (failed) return <img src={publicUrl("brand/ck-logo.svg")} alt="CK" className={`${className ?? ""} float-soft object-contain p-[18%]`} />;
  return (
    <div className={className} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} role="img" aria-label="Emblema CK em 3D. Passe o ponteiro para separar as camadas.">
      {data && (
        <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0, 3.1], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} frameloop={reduced ? "demand" : "always"}>
          <ambientLight intensity={0.55} />
          <directionalLight position={[2.5, 3, 4]} intensity={2.1} color="#fff3d6" />
          <directionalLight position={[-3, -1, 2]} intensity={0.9} color="#c77dff" />
          <pointLight position={[0, 0, 2.2]} intensity={1.2} color="#fccf02" distance={6} />
          <Emblem data={data} explode={hover && interactive ? 0.9 : 0} interactive={interactive} reduced={reduced} />
        </Canvas>
      )}
    </div>
  );
}
