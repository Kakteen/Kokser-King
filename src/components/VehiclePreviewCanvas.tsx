import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createDetailedVehicleRig } from '../game/dealershipModels';
import { createComicGradientMap } from '../game/materials';
import type { VehicleModelType } from '../game/vehiclesData';

interface VehiclePreviewCanvasProps {
  model: VehicleModelType;
  color: string;
  plateText?: string;
  className?: string;
}

export const VehiclePreviewCanvas: React.FC<VehiclePreviewCanvasProps> = ({
  model,
  color,
  plateText = 'APEX',
  className = 'h-56 w-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const paintMatsRef = useRef<THREE.MeshToonMaterial[]>([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = el.clientWidth || 380;
    const height = el.clientHeight || 224;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(5.6, 2.85, 6.2);
    camera.lookAt(0, 0.72, 0);

    const hemi = new THREE.HemisphereLight('#f0f9ff', '#334155', 1.45);
    const sun = new THREE.DirectionalLight('#fffbeb', 1.65);
    sun.position.set(6, 10, 8);
    const rim = new THREE.DirectionalLight('#38bdf8', 0.85);
    rim.position.set(-6, 4, -5);
    scene.add(hemi, sun, rim);

    // Showroom turntable disc
    const grad = createComicGradientMap();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.45, 0.24, 32),
      new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad })
    );
    disc.position.y = -0.12;
    scene.add(disc);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.05, 3.22, 36),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const rig = createDetailedVehicleRig(model, color, '', null, {
      showNameplate: false,
      plateText,
      gradientMap: grad,
    });
    paintMatsRef.current = rig.paintMaterials;
    scene.add(rig.group);

    let raf = 0;
    let last = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      rig.group.rotation.y += dt * 0.65;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!el) return;
      const w = el.clientWidth || 380;
      const h = el.clientHeight || 224;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      paintMatsRef.current = [];
      grad.dispose();
      renderer.dispose();
    };
  }, [model, plateText]);

  // Fast live paint color swap without recreating WebGL context!
  useEffect(() => {
    for (const m of paintMatsRef.current) {
      m.color.set(color);
    }
  }, [color]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-xl border-2 border-zinc-950 bg-[radial-gradient(circle_at_50%_25%,_#1e3a5f_0%,_#0f172a_72%,_#09090b_100%)] ${className}`}
    />
  );
};

/** Crisp stylized comic SVG car card thumbnail (zero extra WebGL contexts!) */
export const VehicleSilhouetteBadge: React.FC<{
  model: VehicleModelType;
  color: string;
  className?: string;
}> = ({ model, color, className = 'h-14 w-full' }) => {
  const getBodyPath = () => {
    switch (model) {
      case 'compact':
        return (
          <>
            <path d="M22 44 L25 32 Q30 20 46 20 L68 20 Q78 20 82 32 L90 36 L90 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M31 31 L35 23 L52 23 L52 31 Z M56 23 L70 23 Q74 23 76 31 L56 31 Z" fill="#0f172a" />
          </>
        );
      case 'sports':
        return (
          <>
            <path d="M12 44 L16 34 L34 32 L48 23 L72 23 L86 32 L98 35 L98 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M14 33 L18 25 L26 25" fill="none" stroke="#09090b" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M40 31 L50 25 L69 25 L78 31 Z" fill="#0f172a" />
          </>
        );
      case 'supercar':
        return (
          <>
            <path d="M10 44 L14 36 L34 31 L54 22 L76 26 L98 37 L100 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M11 35 L15 23 L27 23" fill="none" stroke="#09090b" strokeWidth="4" strokeLinecap="round" />
            <path d="M42 30 L55 24 L74 28 L78 31 Z" fill="#0f172a" />
            <rect x="20" y="42" width="70" height="3" fill="#22d3ee" />
          </>
        );
      case 'suv':
        return (
          <>
            <path d="M16 44 L16 26 Q18 17 28 17 L70 17 Q76 17 80 26 L94 29 L96 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M22 27 L24 20 L48 20 L48 27 Z M52 20 L70 20 L74 27 L52 27 Z" fill="#0f172a" />
            <line x1="25" y1="15" x2="66" y2="15" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
          </>
        );
      case 'offroad':
        return (
          <>
            <path d="M18 41 L18 22 Q20 15 28 15 L62 15 Q68 15 72 24 L92 26 L94 41 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <rect x="11" y="25" width="7" height="12" rx="3" fill="#18181b" stroke="#09090b" strokeWidth="2" />
            <path d="M23 25 L24 18 L44 18 L44 25 Z M48 18 L63 18 L66 25 L48 25 Z" fill="#0f172a" />
            <rect x="92" y="29" width="6" height="10" rx="1" fill="#18181b" />
          </>
        );
      case 'pickup':
        return (
          <>
            <path d="M12 43 L12 31 L48 31 L50 18 L73 18 L80 28 L98 30 L98 43 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M53 28 L54 21 L71 21 L75 28 Z" fill="#0f172a" />
            <path d="M44 31 L47 21" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'luxury':
        return (
          <>
            <path d="M8 44 L12 32 L28 30 L40 20 L74 20 L86 30 L102 32 L102 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M35 29 L43 22 L71 22 L79 29 Z" fill="#0f172a" />
            <rect x="96" y="33" width="6" height="8" fill="#facc15" stroke="#09090b" strokeWidth="1.5" />
          </>
        );
      default:
        return (
          <>
            <path d="M14 44 L18 32 L32 30 L42 20 L70 20 L82 30 L96 33 L96 44 Z" fill={color} stroke="#09090b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M38 29 L44 22 L68 22 L76 29 Z" fill="#0f172a" />
          </>
        );
    }
  };

  return (
    <svg viewBox="0 0 112 56" className={className} aria-hidden="true">
      <ellipse cx="56" cy="48" rx="44" ry="4" fill="#09090b" opacity="0.45" />
      {getBodyPath()}
      <circle cx="30" cy="44" r={model === 'offroad' ? 9 : 7.5} fill="#18181b" stroke="#09090b" strokeWidth="2" />
      <circle cx="30" cy="44" r="3.4" fill="#e2e8f0" />
      <circle cx="80" cy="44" r={model === 'offroad' ? 9 : 7.5} fill="#18181b" stroke="#09090b" strokeWidth="2" />
      <circle cx="80" cy="44" r="3.4" fill="#e2e8f0" />
    </svg>
  );
};
