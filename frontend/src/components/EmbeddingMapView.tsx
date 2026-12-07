import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Play, Pause, Mail, Loader2, GitBranch } from 'lucide-react';
import { api } from '../api';
import type { EmbeddingMapData, EmbeddingPoint } from '../types';

interface EmbeddingMapViewProps {
  onDraftForFounder: (founderId: number) => void;
}

interface ScreenTag {
  id: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  isUser?: boolean;
  rank?: number;
}

export function EmbeddingMapView({ onDraftForFounder }: EmbeddingMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<EmbeddingMapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<EmbeddingPoint | null>(null);
  const [hovered, setHovered] = useState<EmbeddingPoint | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [screenTags, setScreenTags] = useState<ScreenTag[]>([]);

  const [autoRotate, setAutoRotate] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [sectorFilter, setSectorFilter] = useState('');

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const vectorGroupRef = useRef<THREE.Group | null>(null);
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (vectorGroupRef.current) {
      vectorGroupRef.current.visible = showVectors;
    }
  }, [showVectors]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getEmbeddingMap();
        if (!active) return;
        setData(res);
        if (res.founder_points.length > 0) {
          setSelected(res.founder_points[0]);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load 3D embedding map');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount || !data) return;

    const width = mount.clientWidth || 720;
    const height = mount.clientHeight || 520;

    // Scene & Camera (GapMap spacious proportions + subtle depth fog)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f8fafc');
    scene.fog = new THREE.FogExp2(0xf8fafc, 0.022);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(12, 9, 16);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // Lighting for crisp small spherical dots
    const ambient = new THREE.AmbientLight(0xffffff, 0.92);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.75);
    dirLight.position.set(12, 18, 14);
    scene.add(dirLight);

    // OrbitControls (GapMap speed & distance bounds)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate =
      autoRotateRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.autoRotateSpeed = 0.35;
    controls.minDistance = 5;
    controls.maxDistance = 34;
    controlsRef.current = controls;

    // Wide architectural mathematical grid (22x22)
    const gridFloor = new THREE.GridHelper(22, 22, 0xb8c5d9, 0xe2e8f0);
    gridFloor.position.y = -4.5;
    scene.add(gridFloor);

    // Subtle origin hairline axes (PC1, PC2, PC3)
    const axisMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.45 });
    const mkAxis = (a: THREE.Vector3, b: THREE.Vector3) => {
      const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
      return new THREE.Line(geo, axisMat);
    };
    scene.add(mkAxis(new THREE.Vector3(-9, 0, 0), new THREE.Vector3(9, 0, 0)));
    scene.add(mkAxis(new THREE.Vector3(0, -4.5, 0), new THREE.Vector3(0, 6.5, 0)));
    scene.add(mkAxis(new THREE.Vector3(0, 0, -9), new THREE.Vector3(0, 0, 9)));

    // Spread normalized [-1, 1] PCA coords cleanly across spacious 3D volume
    const S = 7.2;
    const userVec = new THREE.Vector3(
      data.user_point.x * S,
      data.user_point.y * (S * 0.65),
      data.user_point.z * S,
    );

    // User Resume Node (Small, crisp dark-ink diamond + thin cobalt ring)
    const userGeo = new THREE.OctahedronGeometry(0.26, 0);
    const userMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0044ff,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.15,
    });
    const userMesh = new THREE.Mesh(userGeo, userMat);
    userMesh.position.copy(userVec);
    scene.add(userMesh);

    const haloGeo = new THREE.RingGeometry(0.36, 0.42, 40);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x0044ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const userHalo = new THREE.Mesh(haloGeo, haloMat);
    userHalo.position.copy(userVec);
    scene.add(userHalo);

    // Founder Dots (Small, crisp, well-separated like GapMap) + Cosine & Sector Lines
    const founderMeshes: THREE.Mesh[] = [];
    const vectorGroup = new THREE.Group();
    vectorGroup.visible = showVectors;
    vectorGroupRef.current = vectorGroup;
    scene.add(vectorGroup);

    const visibleFounders = sectorFilter
      ? data.founder_points.filter((p) => p.sector === sectorFilter)
      : data.founder_points;

    const sectorAnchors = new Map<string, THREE.Vector3>();
    const sectorLinePositions: number[] = [];

    visibleFounders.forEach((pt) => {
      const pos = new THREE.Vector3(pt.x * S, pt.y * (S * 0.65), pt.z * S);
      const isTop5 = pt.rank <= 5;
      const isTop15 = pt.rank <= 15;

      // Fine, precise dot radii matching GapMap's clean visual density
      const radius = isTop5 ? 0.18 : isTop15 ? 0.14 : 0.11;
      const color = isTop5 ? 0x0044ff : isTop15 ? 0x3b82f6 : 0x64748b;

      const geo = new THREE.SphereGeometry(radius, 20, 20);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: isTop5 ? 0x0044ff : 0x000000,
        emissiveIntensity: isTop5 ? 0.18 : 0,
        roughness: 0.35,
        metalness: 0.08,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.userData = { founder: pt };
      scene.add(mesh);
      founderMeshes.push(mesh);

      // Faint sector cluster line (GapMap style)
      const anchor = sectorAnchors.get(pt.sector);
      if (!anchor) {
        sectorAnchors.set(pt.sector, pos);
      } else {
        sectorLinePositions.push(anchor.x, anchor.y, anchor.z, pos.x, pos.y, pos.z);
      }

      // Cosine similarity connection vector from User -> Top 10 Founders
      if (pt.rank <= 10) {
        const linkGeo = new THREE.BufferGeometry().setFromPoints([userVec, pos]);
        const linkLine = new THREE.Line(
          linkGeo,
          new THREE.LineBasicMaterial({
            color: isTop5 ? 0x0044ff : 0x60a5fa,
            transparent: true,
            opacity: isTop5 ? 0.42 : 0.2,
          }),
        );
        vectorGroup.add(linkLine);
      }
    });

    if (sectorLinePositions.length > 0) {
      const secGeo = new THREE.BufferGeometry();
      secGeo.setAttribute('position', new THREE.Float32BufferAttribute(sectorLinePositions, 3));
      const secMat = new THREE.LineBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.16,
      });
      vectorGroup.add(new THREE.LineSegments(secGeo, secMat));
    }

    // Raycasting for hover & click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-10, -10);
    let currentHoveredMesh: THREE.Mesh | null = null;

    function onPointerMove(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    function onClick() {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(founderMeshes, false);
      if (hits.length > 0) {
        const pt = hits[0].object.userData.founder as EmbeddingPoint;
        setSelected(pt);
      }
    }

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onClick);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!mount) return;
      const w = mount.clientWidth || 720;
      const h = mount.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    // Animation loop + crisp 2D HTML tag projection for User + Top 5
    let frameId = 0;
    let tick = 0;
    const labeledFounders = visibleFounders.slice(0, 5);

    function projectToScreen(v: THREE.Vector3, w: number, h: number) {
      const p = v.clone().project(camera);
      return {
        x: (p.x * 0.5 + 0.5) * w,
        y: (-p.y * 0.5 + 0.5) * h,
        visible: p.z < 1,
      };
    }

    function animate() {
      frameId = requestAnimationFrame(animate);
      tick += 1;
      controls.update();

      // Keep user halo facing camera
      userHalo.lookAt(camera.position);

      // Raycast hover scaling
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(founderMeshes, false);
      const hitMesh = hits.length > 0 ? (hits[0].object as THREE.Mesh) : null;

      if (hitMesh !== currentHoveredMesh) {
        if (currentHoveredMesh) {
          currentHoveredMesh.scale.setScalar(1.0);
        }
        currentHoveredMesh = hitMesh;
        if (currentHoveredMesh) {
          currentHoveredMesh.scale.setScalar(1.45);
          renderer.domElement.style.cursor = 'pointer';
          setHovered(currentHoveredMesh.userData.founder as EmbeddingPoint);
        } else {
          renderer.domElement.style.cursor = 'grab';
          setHovered(null);
        }
      }

      renderer.render(scene, camera);

      // Update crisp 2D overlay labels every 3rd frame to keep React light
      if (tick % 3 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const tags: ScreenTag[] = [];

        const uPos = projectToScreen(userVec, w, h);
        if (uPos.visible) {
          tags.push({
            id: 'user',
            label: 'You (Resume)',
            x: uPos.x,
            y: uPos.y,
            isUser: true,
          });
        }

        for (const f of labeledFounders.slice(0, 3)) {
          const p = projectToScreen(
            new THREE.Vector3(f.x * S, f.y * (S * 0.65), f.z * S),
            w,
            h,
          );
          if (p.visible) {
            tags.push({
              id: `f-${f.id}`,
              label: `#${f.rank} ${f.company}`,
              x: p.x,
              y: p.y,
              rank: f.rank,
            });
          }
        }
        setScreenTags(tags);
      }
    }

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      controls.dispose();
      renderer.dispose();
    };
  }, [data, sectorFilter]);

  function handleResetCamera() {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(12, 9, 16);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }

  const sectors = data ? Array.from(new Set(data.founder_points.map((p) => p.sector))).sort() : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            3D Embedding Map (Vector Space)
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Live SVD/PCA projection of 384-dimensional <span className="font-mono-tech text-slate-800">BAAI/bge-small-en-v1.5</span> embeddings stored in PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="px-2.5 py-1.5 text-[12.5px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
          >
            <option value="">All sectors ({data?.founder_points.length ?? 45})</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowVectors((v) => !v)}
            className={`px-2.5 py-1.5 text-[12.5px] font-medium rounded-md border flex items-center gap-1.5 cursor-pointer ${
              showVectors
                ? 'bg-blue-50 text-[#0044FF] border-blue-200'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Cosine vectors</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className="px-2.5 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoRotate ? 'Pause' : 'Orbit'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            className="px-2.5 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-[13px] text-red-700">
          {error}
        </div>
      )}

      {/* Main Split: Interactive Three.js Canvas + Node Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 text-slate-800 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900 ring-2 ring-[#0044FF]/50 inline-block" />
                Your Resume
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0044FF] inline-block" />
                Top 5 Match
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />
                Rank 6–15
              </span>
              <span className="flex items-center gap-1.5 text-slate-500">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" />
                Others
              </span>
            </div>
            <span className="font-mono-tech text-[11px] text-slate-500">
              Drag to orbit · Scroll to zoom · Click any dot
            </span>
          </div>

          <div className="relative w-full h-[520px] bg-[#f8fafc]">
            {loading && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-50/90 text-slate-600 gap-2 text-[13px]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0044FF]" />
                <span>Projecting 384d pgvector embeddings into 3D space...</span>
              </div>
            )}

            {/* Three.js WebGL Mount */}
            <div ref={containerRef} className="w-full h-full" />

            {/* Crisp projected 2D labels for User + Top 5 */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {screenTags.map((tag) => (
                <div
                  key={tag.id}
                  style={{
                    transform: `translate(${Math.round(tag.x)}px, ${Math.round(tag.y - 16)}px) translate(-50%, -100%)`,
                  }}
                  className={`absolute top-0 left-0 px-1.5 py-0.5 rounded text-[10.5px] font-mono-tech whitespace-nowrap border ${
                    tag.isUser
                      ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                      : 'bg-white/90 text-[#0044FF] border-blue-200'
                  }`}
                >
                  {tag.label}
                </div>
              ))}
            </div>

            {/* Precision Hover Tooltip */}
            {hovered && (
              <div
                style={{
                  left: Math.min(hoverPos.x + 14, 500),
                  top: Math.max(hoverPos.y - 12, 12),
                }}
                className="pointer-events-none absolute z-30 bg-white border border-slate-300 rounded-md px-3 py-2 shadow-sm text-[12px] min-w-[200px]"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-slate-900">{hovered.name}</span>
                  <span className="font-mono-tech text-[#0044FF] font-semibold">
                    {hovered.match_score}%
                  </span>
                </div>
                <div className="text-slate-600 text-[11.5px]">
                  {hovered.role}, {hovered.company}
                </div>
                <div className="mt-1 pt-1 border-t border-slate-100 font-mono-tech text-[11px] text-slate-500 flex justify-between">
                  <span>cos: {hovered.cosine_similarity.toFixed(3)}</span>
                  <span>Rank #{hovered.rank}</span>
                </div>
              </div>
            )}
          </div>

          {/* PCA Explained Variance Footer */}
          {data && (
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-mono-tech text-slate-600">
              <span>{data.projection_method}</span>
              <span>
                PC1: {data.variance_explained_percent[0]}% · PC2: {data.variance_explained_percent[1]}% · PC3:{' '}
                {data.variance_explained_percent[2]}%
              </span>
            </div>
          )}
        </div>

        {/* Right: Selected Vector Node Inspector */}
        <div className="lg:col-span-4 space-y-4">
          {selected && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                    Rank #{selected.rank} · {selected.match_score}% match
                  </span>
                  <h2 className="text-[16px] font-semibold text-slate-900 mt-1.5">
                    {selected.name}
                  </h2>
                  <p className="text-[12.5px] text-slate-600">
                    {selected.role}, {selected.company}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded divide-y divide-slate-200 text-[12px]">
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Raw cosine similarity</span>
                  <span className="font-mono-tech font-semibold text-[#0044FF]">
                    {selected.cosine_similarity.toFixed(4)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Semantic / Rule score</span>
                  <span className="font-mono-tech text-slate-900">
                    {selected.semantic_score}% / {selected.structured_score}%
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">3D PCA coords (x,y,z)</span>
                  <span className="font-mono-tech text-slate-800">
                    ({selected.x.toFixed(2)}, {selected.y.toFixed(2)}, {selected.z.toFixed(2)})
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Sector / Stage</span>
                  <span className="text-slate-800 text-right">
                    {selected.sector} · {selected.stage}
                  </span>
                </div>
              </div>

              <div className="p-2.5 bg-blue-50/50 border border-blue-200/80 rounded text-[12px] text-slate-800">
                <div className="text-[11px] font-mono-tech text-slate-500 mb-0.5">
                  Primary commonality
                </div>
                {selected.primary_connection}
              </div>

              <button
                type="button"
                onClick={() => onDraftForFounder(selected.id)}
                className="w-full py-2 px-3.5 text-[13px] font-medium text-white bg-[#0044FF] hover:bg-blue-700 rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Draft email to {selected.name.split(' ')[0]}</span>
              </button>
            </div>
          )}

          {/* How Our System Places & Matches Embeddings */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-[12.5px]">
            <h3 className="text-[13.5px] font-semibold text-slate-900">
              How FoundrMap Matches Vectors
            </h3>
            <div className="space-y-2.5 text-slate-600">
              <div className="flex gap-2.5">
                <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 w-5 h-5 rounded flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <span className="font-medium text-slate-900">384d Local Embedding:</span> Your CV
                  and all 45 founders are embedded via ONNX <span className="font-mono-tech">bge-small-en-v1.5</span> at $0 cost.
                </div>
              </div>
              <div className="flex gap-2.5">
                <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 w-5 h-5 rounded flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <span className="font-medium text-slate-900">pgvector Cosine Distance:</span>{' '}
                  PostgreSQL HNSW index computes angle similarity (<span className="font-mono-tech">&lt;=&gt;</span>) — closer blue dots share deeper domain & stack context.
                </div>
              </div>
              <div className="flex gap-2.5">
                <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 w-5 h-5 rounded flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <span className="font-medium text-slate-900">Hybrid Fact Pruning:</span> Top
                  neighbors are combined with deterministic alumni/stack rules and pruned to ~70
                  tokens before drafting.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
