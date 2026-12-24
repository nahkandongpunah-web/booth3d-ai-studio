 "use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

type Part = { id: string; name: string; mesh: THREE.Mesh; base: THREE.Vector3 };
type PartSnapshot = {
  id: string; name: string; size: [number, number, number];
  position: [number, number, number]; rotation: [number, number, number];
  scale: [number, number, number]; base: [number, number, number];
  color: string; visible: boolean;
};
type Snapshot = PartSnapshot[];

const HISTORY_LIMIT = 60;

export default function BoothEditor() {
  const mount = useRef<HTMLDivElement>(null);
  const engine = useRef<{
    scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer;
    orbit: OrbitControls; gizmo: TransformControls; parts: Part[];
    keyLight: THREE.DirectionalLight; fillLight: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);
  const history = useRef<{ past: Snapshot[]; future: Snapshot[] }>({ past: [], future: [] });
  const transformStart = useRef<Snapshot | null>(null);
  const [items, setItems] = useState<{ id: string; name: string; color: string; visible: boolean; size: number[] }[]>([]);
  const [selectedId, setSelectedId] = useState("wall");
  const [mode, setMode] = useState<"translate" | "rotate" | "scale">("translate");
  const [explode, setExplode] = useState(false);
  const [message, setMessage] = useState("Drag untuk orbit · Scroll untuk zoom · Klik objek untuk memilih");
  const [newName, setNewName] = useState("Panel baru");
  const [reference, setReference] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [renderMode, setRenderMode] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const selected = useMemo(() => items.find(x => x.id === selectedId), [items, selectedId]);

  const takeSnapshot = useCallback((): Snapshot => {
    const e = engine.current;
    if (!e) return [];
    return e.parts.map(p => {
      const g = p.mesh.geometry as THREE.BoxGeometry;
      const m = p.mesh.material as THREE.MeshStandardMaterial;
      return {
        id: p.id, name: p.name,
        size: [g.parameters.width ?? 1, g.parameters.height ?? 1, g.parameters.depth ?? 1],
        position: [p.mesh.position.x, p.mesh.position.y, p.mesh.position.z],
        rotation: [p.mesh.rotation.x, p.mesh.rotation.y, p.mesh.rotation.z],
        scale: [p.mesh.scale.x, p.mesh.scale.y, p.mesh.scale.z],
        base: [p.base.x, p.base.y, p.base.z],
        color: "#" + m.color.getHexString(), visible: p.mesh.visible
      };
    });
  }, []);

  const updateHistoryButtons = useCallback(() => {
    setCanUndo(history.current.past.length > 0);
    setCanRedo(history.current.future.length > 0);
  }, []);

  const recordHistory = useCallback(() => {
    history.current.past.push(takeSnapshot());
    if (history.current.past.length > HISTORY_LIMIT) history.current.past.shift();
    history.current.future = [];
    updateHistoryButtons();
  }, [takeSnapshot, updateHistoryButtons]);

  const refresh = useCallback(() => {
    const e = engine.current;
    if (!e) return;
    setItems(e.parts.map(p => {
      const m = p.mesh.material as THREE.MeshStandardMaterial;
      const g = p.mesh.geometry as THREE.BoxGeometry;
      return {
        id: p.id, name: p.name, color: "#" + m.color.getHexString(),
        visible: p.mesh.visible,
        size: [g.parameters.width ?? 1, g.parameters.height ?? 1, g.parameters.depth ?? 1]
      };
    }));
  }, []);

  const restoreSnapshot = useCallback((snapshot: Snapshot) => {
    const e = engine.current;
    if (!e) return;
    e.gizmo.detach();
    for (const p of e.parts) {
      e.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    e.parts = snapshot.map(s => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(...s.size),
        new THREE.MeshStandardMaterial({ color: s.color, roughness: renderMode ? 0.34 : 0.58, metalness: 0.12 })
      );
      mesh.name = s.name;
      mesh.userData.partId = s.id;
      mesh.position.set(...s.position);
      mesh.rotation.set(...s.rotation);
      mesh.scale.set(...s.scale);
      mesh.visible = s.visible;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      e.scene.add(mesh);
      return { id: s.id, name: s.name, mesh, base: new THREE.Vector3(...s.base) };
    });
    setSelectedId(snapshot.some(s => s.id === selectedId) ? selectedId : (snapshot[0]?.id ?? ""));
    refresh();
  }, [refresh, renderMode, selectedId]);

  const undo = useCallback(() => {
    if (!history.current.past.length) return;
    const current = takeSnapshot();
    const previous = history.current.past.pop()!;
    history.current.future.push(current);
    restoreSnapshot(previous);
    updateHistoryButtons();
    setExplode(false);
    setMessage("Perubahan terakhir dibatalkan (Undo).");
  }, [takeSnapshot, restoreSnapshot, updateHistoryButtons]);

  const redo = useCallback(() => {
    if (!history.current.future.length) return;
    const current = takeSnapshot();
    const next = history.current.future.pop()!;
    history.current.past.push(current);
    restoreSnapshot(next);
    updateHistoryButtons();
    setExplode(false);
    setMessage("Perubahan dikembalikan (Redo).");
  }, [takeSnapshot, restoreSnapshot, updateHistoryButtons]);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0d1523");
    const camera = new THREE.PerspectiveCamera(43, host.clientWidth / host.clientHeight, 0.1, 100);
    camera.position.set(8, 6.5, 9);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.8);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 3.1);
    keyLight.position.set(5, 9, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -10; keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10; keyLight.shadow.camera.bottom = -10;
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xb8d8ff, 1.15);
    fillLight.position.set(-6, 4, -4);
    scene.add(fillLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(35, 35),
      new THREE.MeshStandardMaterial({ color: "#182538", roughness: 0.86, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.08; floor.receiveShadow = true; scene.add(floor);
    const grid = new THREE.GridHelper(22, 22, "#52647b", "#2b3a50");
    grid.position.y = -0.06; scene.add(grid);

    const parts: Part[] = [];
    const add = (id: string, name: string, size: [number, number, number], pos: [number, number, number], color: string) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.08 })
      );
      mesh.name = name; mesh.userData.partId = id; mesh.position.set(...pos);
      mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
      parts.push({ id, name, mesh, base: mesh.position.clone() });
    };
    add("platform", "Platform", [6, .18, 4], [0, .09, 0], "#64748b");
    add("wall", "Dinding belakang", [5.6, 2.8, .16], [0, 1.58, -1.85], "#e2e8f0");
    add("left", "Panel kiri", [.16, 2.8, 3.7], [-2.72, 1.58, 0], "#cbd5e1");
    add("fascia", "Fascia atas", [5.8, .45, .35], [0, 3.18, -1.65], "#0f766e");
    add("counter", "Meja resepsionis", [1.5, 1.05, .75], [0, .7, .9], "#0f766e");
    add("display", "Panel display", [1.15, 1.45, .12], [1.65, 1.05, -1.72], "#d6a44b");

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true; orbit.target.set(0, 1.3, 0); orbit.maxPolarAngle = Math.PI * .49;
    const gizmo = new TransformControls(camera, renderer.domElement);
    gizmo.setMode("translate"); scene.add(gizmo.getHelper());
    gizmo.addEventListener("dragging-changed", e => { orbit.enabled = !(e.value as boolean); });
    gizmo.addEventListener("mouseDown", () => { transformStart.current = takeSnapshot(); });
    gizmo.addEventListener("mouseUp", () => {
      if (transformStart.current) {
        history.current.past.push(transformStart.current);
        if (history.current.past.length > HISTORY_LIMIT) history.current.past.shift();
        history.current.future = [];
        transformStart.current = null;
        updateHistoryButtons(); refresh();
      }
    });

    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const click = (ev: PointerEvent) => {
      if (gizmo.dragging) return;
      const r = renderer.domElement.getBoundingClientRect();
      pointer.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(parts.map(p => p.mesh))[0];
      if (hit) setSelectedId(hit.object.userData.partId as string);
    };
    renderer.domElement.addEventListener("pointerdown", click);
    engine.current = { scene, camera, renderer, orbit, gizmo, parts, keyLight, fillLight, hemi };
    refresh();
    let raf = 0;
    const draw = () => { raf = requestAnimationFrame(draw); orbit.update(); renderer.render(scene, camera); };
    draw();
    const resize = new ResizeObserver(() => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix(); renderer.setSize(host.clientWidth, host.clientHeight);
    });
    resize.observe(host);
    return () => {
      cancelAnimationFrame(raf); resize.disconnect();
      renderer.domElement.removeEventListener("pointerdown", click);
      gizmo.detach(); gizmo.dispose(); orbit.dispose(); renderer.dispose();
      if (host.contains(renderer.domElement)) host.removeChild(renderer.domElement);
      scene.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          Array.isArray(m) ? m.forEach(x => x.dispose()) : m.dispose();
        }
      });
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    const p = e.parts.find(x => x.id === selectedId);
    p ? e.gizmo.attach(p.mesh) : e.gizmo.detach();
  }, [selectedId, items]);

  useEffect(() => { engine.current?.gizmo.setMode(mode); }, [mode]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo(); else undo();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
        ev.preventDefault(); redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.renderer.toneMappingExposure = renderMode ? 1.28 : 1.05;
    e.hemi.intensity = renderMode ? 2.15 : 1.8;
    e.keyLight.intensity = renderMode ? 3.8 : 3.1;
    e.fillLight.intensity = renderMode ? 1.65 : 1.15;
    e.parts.forEach(p => {
      const m = p.mesh.material as THREE.MeshStandardMaterial;
      m.roughness = renderMode ? 0.34 : 0.58;
      m.metalness = renderMode ? 0.16 : 0.08;
    });
    setMessage(renderMode ? "Render Preview aktif · pencahayaan dan material ditingkatkan." : "Mode edit aktif.");
  }, [renderMode, items.length]);

  const changeColor = (v: string) => {
    const p = engine.current?.parts.find(x => x.id === selectedId);
    if (p) { recordHistory(); (p.mesh.material as THREE.MeshStandardMaterial).color.set(v); refresh(); }
  };
  const changeSize = (axis: number, v: number) => {
    const p = engine.current?.parts.find(x => x.id === selectedId);
    if (!p || v <= 0) return;
    recordHistory();
    const g = p.mesh.geometry as THREE.BoxGeometry;
    const d = [g.parameters.width ?? 1, g.parameters.height ?? 1, g.parameters.depth ?? 1];
    d[axis] = v; p.mesh.geometry.dispose();
    p.mesh.geometry = new THREE.BoxGeometry(d[0], d[1], d[2]); refresh();
  };
  const addPart = () => {
    const e = engine.current; if (!e) return;
    recordHistory();
    const id = "custom-" + Date.now();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, .18), new THREE.MeshStandardMaterial({ color: "#0f766e", roughness: .58 }));
    mesh.name = newName || "Komponen baru"; mesh.userData.partId = id;
    mesh.position.set(0, .6, 1.5); mesh.castShadow = true; mesh.receiveShadow = true;
    e.scene.add(mesh); e.parts.push({ id, name: mesh.name, mesh, base: mesh.position.clone() });
    setSelectedId(id); refresh(); setMessage("Komponen baru ditambahkan.");
  };
  const visible = (id: string) => {
    const p = engine.current?.parts.find(x => x.id === id);
    if (p) { recordHistory(); p.mesh.visible = !p.mesh.visible; refresh(); }
  };
  const remove = () => {
    const e = engine.current, p = e?.parts.find(x => x.id === selectedId);
    if (!e || !p) return;
    recordHistory(); e.gizmo.detach(); e.scene.remove(p.mesh);
    p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose();
    e.parts = e.parts.filter(x => x.id !== selectedId);
    setSelectedId(""); refresh(); setMessage("Komponen dihapus.");
  };
  const toggleExplode = () => {
    const e = engine.current; if (!e) return;
    recordHistory();
    const next = !explode;
    e.parts.forEach((p, i) => {
      if (next) {
        const v = p.base.clone();
        if (v.length() < .2) v.set(i % 2 ? 1 : -1, .4, i % 3 ? 1 : -1);
        p.mesh.position.copy(p.base).add(v.normalize().multiplyScalar(.8 + i * .12));
      } else p.mesh.position.copy(p.base);
    });
    setExplode(next); refresh(); setMessage(next ? "Explode View aktif." : "Komponen dirakit kembali.");
  };
  const reset = () => {
    const e = engine.current; if (!e) return;
    e.camera.position.set(8, 6.5, 9); e.orbit.target.set(0, 1.3, 0); e.orbit.update();
  };
  const chooseReference = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMessage("Pilih file gambar JPG, PNG, atau WEBP."); return; }
    if (file.size > 10 * 1024 * 1024) { setMessage("Ukuran gambar maksimal 10 MB."); return; }
    setReference(file);
    setPreview(URL.createObjectURL(file));
    setMessage("Referensi siap. Klik GENERATE 3D untuk menganalisis gambar.");
  };
  const generateFromReference = async () => {
    if (!reference) { setMessage("Upload gambar referensi terlebih dahulu."); return; }
    setBusy(true); setMessage("AI sedang membaca gambar dan menyusun komponen 3D...");
    try {
      const form = new FormData(); form.append("image", reference);
      const response = await fetch("/api/booth-analyze", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Analisis gambar gagal.");
      if (!Array.isArray(result.components) || !result.components.length) throw new Error("AI tidak mengembalikan daftar komponen.");
      const e = engine.current; if (!e) throw new Error("Viewport 3D belum siap.");
      recordHistory(); e.gizmo.detach();
      for (const p of [...e.parts]) {
        e.scene.remove(p.mesh); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose();
      }
      e.parts.splice(0, e.parts.length);
      result.components.slice(0, 30).forEach((c: any, i: number) => {
        const dims = Array.isArray(c.size) ? c.size : [2, 1, .15];
        const w = Math.max(.05, Math.min(12, Number(dims[0]) || 2));
        const h = Math.max(.05, Math.min(8, Number(dims[1]) || 1));
        const d = Math.max(.05, Math.min(8, Number(dims[2]) || .15));
        const pos = Array.isArray(c.position) ? c.position : [0, h / 2, 0];
        const x = Math.max(-8, Math.min(8, Number(pos[0]) || 0));
        const y = Math.max(0, Math.min(8, Number(pos[1]) || h / 2));
        const z = Math.max(-8, Math.min(8, Number(pos[2]) || 0));
        const color = typeof c.color === "string" && /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : "#cbd5e1";
        const id = "ai-" + i + "-" + Date.now();
        const name = String(c.name || `Komponen ${i + 1}`).slice(0, 70);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: .48, metalness: .1 }));
        mesh.name = name; mesh.userData.partId = id; mesh.position.set(x, y, z);
        mesh.castShadow = true; mesh.receiveShadow = true; e.scene.add(mesh);
        e.parts.push({ id, name, mesh, base: mesh.position.clone() });
      });
      setSelectedId(e.parts[0]?.id || ""); setExplode(false); refresh();
      setMessage(`Berhasil membuat ${e.parts.length} komponen dari referensi. Ukuran dan sisi tersembunyi masih perkiraan.`);
    } catch (err: any) {
      setMessage(err?.message || "Terjadi kesalahan saat membuat model.");
    } finally { setBusy(false); }
  };

  return <main className="studio">
    <header className="topbar">
      <div className="brand">B3</div><div><b>Booth3D AI Studio</b><small>EXHIBITION DESIGN WORKSPACE</small></div>
      <span className="tag">INTERACTIVE EDITOR</span>
      <button onClick={undo} disabled={!canUndo} title="Ctrl+Z">↶ Undo</button>
      <button onClick={redo} disabled={!canRedo} title="Ctrl+Y">↷ Redo</button>
      <button onClick={reset}>Reset View</button>
    </header>
    <div className="layout">
      <aside className="side">
        <label>PROJECT</label><h2>Untitled Booth</h2><p>Ruang kerja desain pameran 3D.</p>
        <section className="card">
          <h3>COMPONENTS <em>{items.length}</em></h3>
          {items.map(x => <div className={"part " + (x.id === selectedId ? "active" : "")} key={x.id}>
            <button onClick={() => setSelectedId(x.id)}>● {x.name}</button>
            <button className="eye" onClick={() => visible(x.id)}>{x.visible ? "◉" : "○"}</button>
          </div>)}
          <div className="add"><input value={newName} onChange={e => setNewName(e.target.value)} /><button onClick={addPart}>+ Tambah</button></div>
        </section>
        <section className="card ai-card">
          <h3>AI DESIGN</h3><p>Upload gambar booth sebagai referensi. AI akan membaca susunan booth dan membangun komponen 3D perkiraan.</p>
          <input ref={fileInput} className="file-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => chooseReference(e.target.files?.[0])} />
          <button className="upload" onClick={() => fileInput.current?.click()}>＋ Upload Referensi</button>
          {preview && <div className="reference-preview"><img src={preview} alt="Preview referensi booth" /><div><b>{reference?.name}</b><small>Gambar referensi terpilih</small><button onClick={() => { setReference(null); URL.revokeObjectURL(preview); setPreview(""); if (fileInput.current) fileInput.current.value = ""; }}>Hapus gambar</button></div></div>}
          <button className="generate" disabled={busy || !reference} onClick={generateFromReference}>{busy ? "MENGANALISIS..." : "GENERATE 3D ↗"}</button>
          <small>AI berjalan melalui server. Perlu GEMINI_API_KEY di Vercel.</small>
        </section>
      </aside>
      <section className="center">
        <div className="toolbar">
          <div><label>3D VIEWPORT</label><small>Drag: orbit · Scroll: zoom · Klik: pilih objek</small></div>
          <div className="tools">
            <button className={mode === "translate" ? "on" : ""} onClick={() => setMode("translate")}>↔ Move</button>
            <button className={mode === "rotate" ? "on" : ""} onClick={() => setMode("rotate")}>⟳ Rotate</button>
            <button className={mode === "scale" ? "on" : ""} onClick={() => setMode("scale")}>⤢ Scale</button>
            <button className={renderMode ? "on" : ""} onClick={() => setRenderMode(v => !v)}>✧ {renderMode ? "Edit Mode" : "Render Preview"}</button>
          </div>
        </div>
        <div className="viewport" ref={mount} />
        <div className="status">{message}</div>
        <div className="actions">
          <button onClick={toggleExplode}>{explode ? "Assemble" : "✣ Explode View"}</button>
          <button onClick={reset}>⌖ Reset Camera</button>
          <button disabled={!selectedId} onClick={remove}>⌫ Hapus komponen</button>
        </div>
      </section>
      <aside className="side inspector">
        <label>INSPECTOR</label><h2>Properti komponen</h2>
        {selected ? <>
          <div className="selected">{selected.name}</div><label>Warna / Material</label>
          <div className="color"><input type="color" value={selected.color} onChange={e => changeColor(e.target.value)} /><span>{selected.color.toUpperCase()}</span></div>
          <label>Dimensi (meter)</label>
          <div className="dims">{["Lebar", "Tinggi", "Kedalaman"].map((n, i) => <div key={n}>{n}<input type="number" min=".05" step=".05" value={selected.size[i]} onChange={e => changeSize(i, Number(e.target.value))} /></div>)}</div>
          <p className="warning">Dimensi ini contoh geometri dasar, bukan gambar kerja produksi.</p>
        </> : <p>Pilih komponen untuk mengedit.</p>}
        <section className="card"><h3>HISTORY</h3><p>Undo/Redo tersedia melalui tombol atau shortcut Ctrl+Z dan Ctrl+Y. Riwayat disimpan selama halaman editor terbuka.</p></section>
        <section className="card"><h3>TOOLS</h3><p>Gunakan Move, Rotate, Scale untuk mengubah objek langsung di viewport.</p><p>Explode View memisahkan komponen untuk inspeksi.</p></section>
        <section className="card"><h3>EXPORT</h3><p>Ekspor GLB / OBJ akan ditambahkan pada tahap berikutnya.</p></section>
      </aside>
    </div>
  </main>;
}
