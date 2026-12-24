"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Part = { name: string; object: THREE.Mesh; };

export default function BoothEditor() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Editor 3D siap. Model contoh masih berupa geometri dasar.");
  const [selected, setSelected] = useState("Belum ada komponen dipilih");

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#111827");
    scene.fog = new THREE.Fog("#111827", 14, 32);

    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.set(7, 6, 9);
    camera.lookAt(0, 1.4, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    scene.add(key);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: "#202b3b", roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.03;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.add(new THREE.GridHelper(20, 20, "#64748b", "#334155"));

    const parts: Part[] = [];
    const addBox = (name: string, size: [number, number, number], pos: [number, number, number], color: string) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
      );
      mesh.name = name;
      mesh.position.set(...pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      parts.push({ name, object: mesh });
    };

    // Contoh visual awal: bukan hasil AI dan bukan gambar kerja produksi.
    addBox("Platform", [6, 0.18, 4], [0, 0.09, 0], "#64748b");
    addBox("Dinding belakang", [5.6, 2.8, 0.16], [0, 1.58, -1.85], "#e2e8f0");
    addBox("Panel kiri", [0.16, 2.8, 3.7], [-2.72, 1.58, 0], "#cbd5e1");
    addBox("Fascia atas", [5.8, 0.45, 0.35], [0, 3.18, -1.65], "#0f766e");
    addBox("Meja resepsionis", [1.5, 1.05, 0.75], [0, 0.7, 0.9], "#0f766e");

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(parts.map(p => p.object))[0];
      setSelected(hit ? hit.object.name : "Tidak ada komponen dipilih");
    };
    renderer.domElement.addEventListener("click", onClick);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    const resize = () => {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", resize);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      renderer.domElement.removeEventListener("click", onClick);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      scene.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const material = obj.material;
          if (Array.isArray(material)) material.forEach(m => m.dispose());
          else material.dispose();
        }
      });
    };
  }, []);

  async function checkAI() {
    setStatus("Memeriksa koneksi layanan AI...");
    try {
      const response = await fetch("/api/booth-analyze", { method: "POST" });
      const data = await response.json();
      setStatus(data.message ?? "Layanan AI belum dikonfigurasi.");
    } catch {
      setStatus("Server belum berjalan. Jalankan aplikasi melalui panduan README.");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">B3</div>
        <div><strong>Booth3D AI Studio</strong><small>EXHIBITION DESIGN WORKSPACE</small></div>
        <span className="top-pill">PROTOTYPE FOUNDATION</span>
      </header>
      <section className="workspace">
        <aside className="sidebar">
          <p className="eyebrow">PROJECT</p>
          <h2>Untitled Booth</h2>
          <p className="muted">Ruang kerja desain pameran 3D.</p>
          <div className="panel">
            <p className="eyebrow">COMPONENTS</p>
            {["Platform", "Dinding belakang", "Panel kiri", "Fascia atas", "Meja resepsionis"].map(item =>
              <div className="component-row" key={item}><span className="dot" />{item}</div>
            )}
          </div>
          <div className="panel">
            <p className="eyebrow">AI DESIGN</p>
            <p className="muted">Analisis gambar dan pembuatan geometri AI akan dihubungkan setelah konfigurasi server aman.</p>
            <button className="secondary-button" onClick={checkAI}>Periksa koneksi AI</button>
          </div>
        </aside>
        <section className="viewport-area">
          <div className="viewport-heading"><span>3D VIEWPORT</span><span className="muted">Klik komponen untuk memilih</span></div>
          <div className="viewport" ref={mountRef} />
          <div className="statusbar">{status}</div>
        </section>
        <aside className="inspector">
          <p className="eyebrow">INSPECTOR</p>
          <h3>Komponen terpilih</h3>
          <div className="selection-box">{selected}</div>
          <p className="muted">Kontrol posisi, rotasi, ukuran, material, bongkar-pasang, dan ekspor akan dikembangkan bertahap.</p>
          <div className="notice">Model yang terlihat adalah contoh geometri dasar, bukan hasil konversi AI dari gambar referensi.</div>
        </aside>
      </section>
    </main>
  );
}
