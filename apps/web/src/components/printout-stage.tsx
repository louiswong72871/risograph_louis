"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { studioImage } from "@/lib/public-media";

const MACHINE_ASPECT = 1920 / 1088;
const CYCLE_SECONDS = 5.6;
const SLOT = { u: 0.47, v: 0.47 };

const SHEETS = [
  { file: "print-surf.webp", endU: 0.12, endV: 0.58, rotation: -0.22 },
  { file: "print-tram.webp", endU: 0.24, endV: 0.74, rotation: 0.14 },
  { file: "print-flowers.webp", endU: 0.06, endV: 0.68, rotation: -0.08 },
] as const;

export function PrintoutStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = canvas?.parentElement ?? null;
    if (!canvas || !stage || reduced) return;
    const host = stage;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    camera.position.z = 5;

    const textures: THREE.Texture[] = [];
    const loader = new THREE.TextureLoader();

    function loadTexture(src: string) {
      const texture = loader.load(src);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.push(texture);
      return texture;
    }

    const machine = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: loadTexture(studioImage("riso-machine.webp")) }),
    );
    scene.add(machine);

    const sheets = SHEETS.map((sheet, index) => {
      const group = new THREE.Group();
      const backingMaterial = new THREE.MeshBasicMaterial({ color: 0xfefaf1, transparent: true });
      const pictureMaterial = new THREE.MeshBasicMaterial({
        map: loadTexture(studioImage(sheet.file)),
        transparent: true,
      });
      const backing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backingMaterial);
      const picture = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.82), pictureMaterial);
      picture.position.z = 0.01;
      group.add(backing, picture);
      group.renderOrder = index + 1;
      scene.add(group);
      return { group, backingMaterial, pictureMaterial, sheet };
    });

    let coverW = 1;
    let coverH = 1;
    let onScreen = true;

    function layout() {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width < 2 || height < 2) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      if (width / height > MACHINE_ASPECT) {
        coverW = width;
        coverH = width / MACHINE_ASPECT;
      } else {
        coverH = height;
        coverW = height * MACHINE_ASPECT;
      }
      machine.scale.set(coverW, coverH, 1);
    }

    function place(u: number, v: number) {
      return { x: (u - 0.5) * coverW, y: (0.5 - v) * coverH };
    }

    const resize = new ResizeObserver(layout);
    resize.observe(host);
    layout();

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
    });
    observer.observe(host);

    let frame = 0;
    let elapsed = 0;
    let last = performance.now();

    function tick(now: number) {
      frame = window.requestAnimationFrame(tick);
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!onScreen || document.hidden) return;
      elapsed += delta;

      const sheetH = coverH * 0.16;
      const sheetW = sheetH * 1.28;
      sheets.forEach(({ group, backingMaterial, pictureMaterial, sheet }, index) => {
        const local = (elapsed / CYCLE_SECONDS + index / sheets.length) % 1;
        const travel = local < 0.76 ? 1 - (1 - local / 0.76) ** 3 : 1;
        const start = place(SLOT.u, SLOT.v);
        const end = place(sheet.endU, sheet.endV);
        group.position.set(
          start.x + (end.x - start.x) * travel,
          start.y + (end.y - start.y) * travel,
          0.2,
        );
        group.rotation.z = sheet.rotation * travel;
        const scale = 0.22 + 0.78 * Math.min(1, local / 0.34);
        group.scale.set(sheetW * scale, sheetH * scale, 1);
        const fadeIn = Math.min(1, local / 0.1);
        const fadeOut = local > 0.82 ? Math.max(0, (1 - local) / 0.18) : 1;
        const opacity = fadeIn * fadeOut;
        backingMaterial.opacity = opacity;
        pictureMaterial.opacity = opacity;
      });
      renderer.render(scene, camera);
    }

    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
    };
  }, [reduced]);

  return (
    <div className="absolute inset-0">
      <Image
        src={studioImage("riso-machine.webp")}
        alt="孔版印刷機出紙"
        fill
        unoptimized
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      {reduced ? null : <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />}
    </div>
  );
}
