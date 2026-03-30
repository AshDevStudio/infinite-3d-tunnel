"use client";

import React, { useRef, useLayoutEffect, useEffect } from "react";
import gsap from "gsap";
import * as THREE from "three";

interface HeroProps {
  isDarkMode: boolean;
}

const TUNNEL_WIDTH = 24;
const TUNNEL_HEIGHT = 16;
const SEGMENT_DEPTH = 6;
const NUM_SEGMENTS = 14;
const FLOOR_COLS = 6;
const WALL_ROWS = 4;
const COL_WIDTH = TUNNEL_WIDTH / FLOOR_COLS;
const ROW_HEIGHT = TUNNEL_HEIGHT / WALL_ROWS;

const IMAGE_URLS = [
  "/bear.webp",
  "/bulldog.webp",
  "/crocs.webp",
  "/crocs2.webp",
  "/crow.webp",
  "/foxy.webp",
  "/globe.webp",
  "/gori.webp",
  "/owl.webp",
  "/redPanda.webp",
  "/snake.webp",
  "/tiger.webp",
  "/tiger2.webp",
];

const Hero: React.FC<HeroProps> = ({ isDarkMode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const segmentsRef = useRef<THREE.Group[]>([]);
  const scrollPosRef = useRef(0);
  const smoothZRef = useRef(0);

  // Shared loader + cache — images load ONCE, never again
  const loaderRef = useRef(new THREE.TextureLoader());
  const texCacheRef = useRef<Map<string, THREE.Texture>>(new Map());

  const populateImages = (
    group: THREE.Group,
    w: number,
    h: number,
    d: number
  ) => {
    const margin = 0.4;

    const addImg = (
      pos: THREE.Vector3,
      rot: THREE.Euler,
      wd: number,
      ht: number
    ) => {
      const url = IMAGE_URLS[Math.floor(Math.random() * IMAGE_URLS.length)];
      const geom = new THREE.PlaneGeometry(wd - margin, ht - margin);
      const mat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });

      const cached = texCacheRef.current.get(url);
      if (cached) {
        // Already loaded — use immediately, no stutter
        mat.map = cached;
        mat.needsUpdate = true;
        gsap.to(mat, { opacity: 0.85, duration: 0.5 });
      } else {
        loaderRef.current.load(url, (tex) => {
          tex.minFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          texCacheRef.current.set(url, tex);
          mat.map = tex;
          mat.needsUpdate = true;
          gsap.to(mat, { opacity: 0.85, duration: 1 });
        });
      }

      const m = new THREE.Mesh(geom, mat);
      m.position.copy(pos);
      m.rotation.copy(rot);
      m.name = "slab_image";
      group.add(m);
    };

    let lastFloorIdx = -999;
    for (let i = 0; i < FLOOR_COLS; i++) {
      if (i > lastFloorIdx + 1 && Math.random() > 0.8) {
        addImg(
          new THREE.Vector3(-w + i * COL_WIDTH + COL_WIDTH / 2, -h, -d / 2),
          new THREE.Euler(-Math.PI / 2, 0, 0),
          COL_WIDTH,
          d
        );
        lastFloorIdx = i;
      }
    }

    let lastCeilIdx = -999;
    for (let i = 0; i < FLOOR_COLS; i++) {
      if (i > lastCeilIdx + 1 && Math.random() > 0.88) {
        addImg(
          new THREE.Vector3(-w + i * COL_WIDTH + COL_WIDTH / 2, h, -d / 2),
          new THREE.Euler(Math.PI / 2, 0, 0),
          COL_WIDTH,
          d
        );
        lastCeilIdx = i;
      }
    }

    let lastLeftIdx = -999;
    for (let i = 0; i < WALL_ROWS; i++) {
      if (i > lastLeftIdx + 1 && Math.random() > 0.8) {
        addImg(
          new THREE.Vector3(-w, -h + i * ROW_HEIGHT + ROW_HEIGHT / 2, -d / 2),
          new THREE.Euler(0, Math.PI / 2, 0),
          d,
          ROW_HEIGHT
        );
        lastLeftIdx = i;
      }
    }

    let lastRightIdx = -999;
    for (let i = 0; i < WALL_ROWS; i++) {
      if (i > lastRightIdx + 1 && Math.random() > 0.8) {
        addImg(
          new THREE.Vector3(w, -h + i * ROW_HEIGHT + ROW_HEIGHT / 2, -d / 2),
          new THREE.Euler(0, -Math.PI / 2, 0),
          d,
          ROW_HEIGHT
        );
        lastRightIdx = i;
      }
    }
  };

  const recycleSegment = (seg: THREE.Group) => {
    const toRemove: THREE.Object3D[] = [];
    seg.traverse((c) => {
      if (c.name === "slab_image") toRemove.push(c);
    });
    toRemove.forEach((c) => {
      seg.remove(c);
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        const mat = c.material as THREE.MeshBasicMaterial;
        // IMPORTANT: do NOT dispose mat.map — texture lives in cache
        mat.map = null;
        mat.dispose();
      }
    });
    const w = TUNNEL_WIDTH / 2;
    const h = TUNNEL_HEIGHT / 2;
    populateImages(seg, w, h, SEGMENT_DEPTH);
  };

  const createSegment = (zPos: number) => {
    const group = new THREE.Group();
    group.position.z = zPos;

    const w = TUNNEL_WIDTH / 2;
    const h = TUNNEL_HEIGHT / 2;
    const d = SEGMENT_DEPTH;

    const lineMat = new THREE.LineBasicMaterial({
      color: 0xb0b0b0,
      transparent: true,
      opacity: 0.5,
    });

    const verts: number[] = [];

    for (let i = 0; i <= FLOOR_COLS; i++) {
      const x = -w + i * COL_WIDTH;
      verts.push(x, -h, 0, x, -h, -d);
      verts.push(x, h, 0, x, h, -d);
    }
    for (let i = 1; i < WALL_ROWS; i++) {
      const y = -h + i * ROW_HEIGHT;
      verts.push(-w, y, 0, -w, y, -d);
      verts.push(w, y, 0, w, y, -d);
    }
    verts.push(-w, -h, 0, w, -h, 0);
    verts.push(-w, h, 0, w, h, 0);
    verts.push(-w, -h, 0, -w, h, 0);
    verts.push(w, -h, 0, w, h, 0);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    group.add(new THREE.LineSegments(geo, lineMat));

    populateImages(group, w, h, d);
    return group;
  };

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    // Preload all textures into cache before any segment needs them
    IMAGE_URLS.forEach((url) => {
      if (!texCacheRef.current.has(url)) {
        loaderRef.current.load(url, (tex) => {
          tex.minFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          texCacheRef.current.set(url, tex);
        });
      }
    });

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const W = window.innerWidth;
    const H = window.innerHeight;

    const camera = new THREE.PerspectiveCamera(70, W / H, 0.1, 1000);
    camera.position.set(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;

    const segments: THREE.Group[] = [];
    for (let i = 0; i < NUM_SEGMENTS; i++) {
      const seg = createSegment(-i * SEGMENT_DEPTH);
      scene.add(seg);
      segments.push(seg);
    }
    segmentsRef.current = segments;

    let frameId: number;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!cameraRef.current || !sceneRef.current || !rendererRef.current)
        return;

      // Smooth scroll — same lerp speed as original (0.1)
      const targetZ = -scrollPosRef.current * 0.05;
      smoothZRef.current += (targetZ - smoothZRef.current) * 0.1;
      cameraRef.current.position.z = smoothZRef.current;

      const tunnelLength = NUM_SEGMENTS * SEGMENT_DEPTH;
      const camZ = cameraRef.current.position.z;

      segmentsRef.current.forEach((seg) => {
        if (seg.position.z > camZ + SEGMENT_DEPTH) {
          const minZ = segmentsRef.current.reduce(
            (m, s) => Math.min(m, s.position.z),
            0
          );
          seg.position.z = minZ - SEGMENT_DEPTH;
          recycleSegment(seg);
        }

        if (seg.position.z < camZ - tunnelLength - SEGMENT_DEPTH) {
          const maxZ = segmentsRef.current.reduce(
            (m, s) => Math.max(m, s.position.z),
            -999999
          );
          seg.position.z = maxZ + SEGMENT_DEPTH;
          recycleSegment(seg);
        }
      });

      rendererRef.current.render(sceneRef.current, cameraRef.current);
    };

    animate();

    const onScroll = () => {
      scrollPosRef.current = window.scrollY;
    };

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(frameId);
      texCacheRef.current.forEach((t) => t.dispose());
      texCacheRef.current.clear();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;

    const bgHex = isDarkMode ? 0x050505 : 0xffffff;
    const lineHex = isDarkMode ? 0x555555 : 0xb0b0b0;
    const lineOp = isDarkMode ? 0.35 : 0.5;

    sceneRef.current.background = new THREE.Color(bgHex);

    if (sceneRef.current.fog) {
      (sceneRef.current.fog as THREE.FogExp2).color.setHex(bgHex);
    }

    segmentsRef.current.forEach((seg) => {
      seg.children.forEach((child) => {
        if (child instanceof THREE.LineSegments) {
          const mat = child.material as THREE.LineBasicMaterial;
          mat.color.setHex(lineHex);
          mat.opacity = lineOp;
          mat.needsUpdate = true;
        }
      });
    });
  }, [isDarkMode]);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 30, scale: 0.95 },
        { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: "power3.out", delay: 0.5 }
      );
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-[10000vh] transition-colors duration-700 ${
        isDarkMode ? "bg-[#050505]" : "bg-white"
      }`}
    >
      <div className="fixed inset-0 w-full h-full overflow-hidden z-0">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      <div className="fixed inset-0 z-10 flex items-center justify-center pointer-events-none">
        <div
          ref={contentRef}
          className="text-center flex flex-col items-center max-w-3xl px-6 pointer-events-auto mix-blend-multiply-normal"
        >
          <h1
            className={`text-[5rem] md:text-[7rem] lg:text-[8rem] leading-[0.85] font-bold tracking-tighter mb-8 transition-colors duration-500 ${
              isDarkMode ? "text-white" : "text-dark"
            }`}
          >
            Clone yourself.
          </h1>

          <p
            className={`text-lg md:text-xl font-normal max-w-lg leading-relaxed mb-10 transition-colors duration-500 ${
              isDarkMode ? "text-gray-400" : "text-muted"
            }`}
          >
            Build the digital version of you to scale your expertise and
            availability,{" "}
            <span className="text-accent font-medium">infinitely</span>
          </p>

          <div className="flex items-center gap-6">
         
          </div>
        </div>
      </div>
    </div>
  );
};

export default Hero;