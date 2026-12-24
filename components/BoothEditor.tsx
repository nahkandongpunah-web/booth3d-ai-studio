"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

type Part={id:string;name:string;mesh:THREE.Mesh;base:THREE.Vector3};
export default function BoothEditor(){
 const mount=useRef<HTMLDivElement>(null);
 const engine=useRef<{scene:THREE.Scene;camera:THREE.PerspectiveCamera;renderer:THREE.WebGLRenderer;orbit:OrbitControls;gizmo:TransformControls;parts:Part[]}|null>(null);
 const [items,setItems]=useState<{id:string;name:string;color:string;visible:boolean;size:number[]}[]>([]);
 const [selectedId,setSelectedId]=useState("wall");
 const [mode,setMode]=useState<"translate"|"rotate"|"scale">("translate");
 const [explode,setExplode]=useState(false);
 const [message,setMessage]=useState("Drag untuk orbit · Scroll untuk zoom · Klik objek untuk memilih");
 const [newName,setNewName]=useState("Panel baru");
 const selected=useMemo(()=>items.find(x=>x.id===selectedId),[items,selectedId]);

 useEffect(()=>{
  const host=mount.current;if(!host)return;
  const scene=new THREE.Scene();scene.background=new THREE.Color("#0d1523");
  const camera=new THREE.PerspectiveCamera(43,host.clientWidth/host.clientHeight,.1,100);camera.position.set(8,6.5,9);
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(host.clientWidth,host.clientHeight);renderer.shadowMap.enabled=true;renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x334155,2));
  const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,9,7);light.castShadow=true;scene.add(light);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(35,35),new THREE.MeshStandardMaterial({color:"#182538",roughness:.9}));floor.rotation.x=-Math.PI/2;floor.position.y=-.08;floor.receiveShadow=true;scene.add(floor);
  const grid=new THREE.GridHelper(22,22,"#52647b","#2b3a50");grid.position.y=-.06;scene.add(grid);
  const parts:Part[]=[];
  const add=(id:string,name:string,size:[number,number,number],pos:[number,number,number],color:string)=>{
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color,roughness:.6,metalness:.06}));
   mesh.name=name;mesh.userData.partId=id;mesh.position.set(...pos);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);parts.push({id,name,mesh,base:mesh.position.clone()});
  };
  add("platform","Platform",[6,.18,4],[0,.09,0],"#64748b");
  add("wall","Dinding belakang",[5.6,2.8,.16],[0,1.58,-1.85],"#e2e8f0");
  add("left","Panel kiri",[.16,2.8,3.7],[-2.72,1.58,0],"#cbd5e1");
  add("fascia","Fascia atas",[5.8,.45,.35],[0,3.18,-1.65],"#0f766e");
  add("counter","Meja resepsionis",[1.5,1.05,.75],[0,.7,.9],"#0f766e");
  add("display","Panel display",[1.15,1.45,.12],[1.65,1.05,-1.72],"#d6a44b");
  const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.target.set(0,1.3,0);orbit.maxPolarAngle=Math.PI*.49;
  const gizmo=new TransformControls(camera,renderer.domElement);gizmo.setMode("translate");scene.add(gizmo.getHelper());gizmo.addEventListener("dragging-changed",e=>orbit.enabled=!(e.value as boolean));
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const click=(e:PointerEvent)=>{if(gizmo.dragging)return;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(parts.map(p=>p.mesh))[0];if(hit)setSelectedId(hit.object.userData.partId as string)};
  renderer.domElement.addEventListener("pointerdown",click);
  engine.current={scene,camera,renderer,orbit,gizmo,parts};
  const sync=()=>setItems(parts.map(p=>{const m=p.mesh.material as THREE.MeshStandardMaterial;const g=p.mesh.geometry as THREE.BoxGeometry;return{id:p.id,name:p.name,color:"#"+m.color.getHexString(),visible:p.mesh.visible,size:[g.parameters.width??1,g.parameters.height??1,g.parameters.depth??1]}}));
  sync();let raf=0;const draw=()=>{raf=requestAnimationFrame(draw);orbit.update();renderer.render(scene,camera)};draw();
  const resize=new ResizeObserver(()=>{if(!host.clientWidth||!host.clientHeight)return;camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight)});resize.observe(host);
  return()=>{cancelAnimationFrame(raf);resize.disconnect();renderer.domElement.removeEventListener("pointerdown",click);gizmo.detach();gizmo.dispose();orbit.dispose();renderer.dispose();if(host.contains(renderer.domElement))host.removeChild(renderer.domElement);scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const m=o.material;Array.isArray(m)?m.forEach(x=>x.dispose()):m.dispose()}});engine.current=null};
 },[]);
 useEffect(()=>{const e=engine.current;if(!e)return;const p=e.parts.find(x=>x.id===selectedId);p?e.gizmo.attach(p.mesh):e.gizmo.detach()},[selectedId,items]);
 useEffect(()=>{engine.current?.gizmo.setMode(mode)},[mode]);
 const refresh=()=>{const e=engine.current;if(!e)return;setItems(e.parts.map(p=>{const m=p.mesh.material as THREE.MeshStandardMaterial;const g=p.mesh.geometry as THREE.BoxGeometry;return{id:p.id,name:p.name,color:"#"+m.color.getHexString(),visible:p.mesh.visible,size:[g.parameters.width??1,g.parameters.height??1,g.parameters.depth??1]}}))};
 const changeColor=(v:string)=>{const p=engine.current?.parts.find(x=>x.id===selectedId);if(p){(p.mesh.material as THREE.MeshStandardMaterial).color.set(v);refresh()}};
 const changeSize=(axis:number,v:number)=>{const p=engine.current?.parts.find(x=>x.id===selectedId);if(!p||v<=0)return;const g=p.mesh.geometry as THREE.BoxGeometry;const d=[g.parameters.width??1,g.parameters.height??1,g.parameters.depth??1];d[axis]=v;p.mesh.geometry.dispose();p.mesh.geometry=new THREE.BoxGeometry(d[0],d[1],d[2]);refresh()};
 const addPart=()=>{const e=engine.current;if(!e)return;const id="custom-"+Date.now();const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.2,1,.18),new THREE.MeshStandardMaterial({color:"#0f766e"}));mesh.name=newName||"Komponen baru";mesh.userData.partId=id;mesh.position.set(0,.6,1.5);mesh.castShadow=true;e.scene.add(mesh);e.parts.push({id,name:mesh.name,mesh,base:mesh.position.clone()});setSelectedId(id);refresh();setMessage("Komponen baru ditambahkan")};
 const visible=(id:string)=>{const p=engine.current?.parts.find(x=>x.id===id);if(p){p.mesh.visible=!p.mesh.visible;refresh()}};
 const remove=()=>{const e=engine.current,p=e?.parts.find(x=>x.id===selectedId);if(!e||!p)return;e.gizmo.detach();e.scene.remove(p.mesh);p.mesh.geometry.dispose();(p.mesh.material as THREE.Material).dispose();e.parts=e.parts.filter(x=>x.id!==selectedId);setSelectedId("");refresh();setMessage("Komponen dihapus")};
 const toggleExplode=()=>{const e=engine.current;if(!e)return;const next=!explode;e.parts.forEach((p,i)=>{if(next){const v=p.base.clone();if(v.length()<.2)v.set(i%2?1:-1,.4,i%3?1:-1);p.mesh.position.copy(p.base).add(v.normalize().multiplyScalar(.8+i*.12))}else p.mesh.position.copy(p.base)});setExplode(next);setMessage(next?"Explode View aktif":"Komponen dirakit kembali")};
 const reset=()=>{const e=engine.current;if(!e)return;e.camera.position.set(8,6.5,9);e.orbit.target.set(0,1.3,0);e.orbit.update()};
 return <main className="studio">
  <header className="topbar"><div className="brand">B3</div><div><b>Booth3D AI Studio</b><small>EXHIBITION DESIGN WORKSPACE</small></div><span className="tag">INTERACTIVE EDITOR</span><button onClick={reset}>Reset View</button></header>
  <div className="layout">
   <aside className="side"><label>PROJECT</label><h2>Untitled Booth</h2><p>Ruang kerja desain pameran 3D.</p>
    <section className="card"><h3>COMPONENTS <em>{items.length}</em></h3>{items.map(x=><div className={"part "+(x.id===selectedId?"active":"")} key={x.id}><button onClick={()=>setSelectedId(x.id)}>● {x.name}</button><button className="eye" onClick={()=>visible(x.id)}>{x.visible?"◉":"○"}</button></div>)}<div className="add"><input value={newName} onChange={e=>setNewName(e.target.value)}/><button onClick={addPart}>+ Tambah</button></div></section>
    <section className="card"><h3>AI DESIGN</h3><p>Analisis gambar dan konversi AI akan dihubungkan melalui server aman.</p><button className="generate" onClick={()=>setMessage("Generate 3D belum aktif. Integrasi AI image-to-geometry adalah tahap berikutnya.")}>GENERATE 3D ↗</button><small>AI belum aktif — belum ada API yang dipasang.</small></section>
   </aside>
   <section className="center"><div className="toolbar"><div><label>3D VIEWPORT</label><small>Drag: orbit · Scroll: zoom · Klik: pilih objek</small></div><div className="tools"><button className={mode==="translate"?"on":""} onClick={()=>setMode("translate")}>↔ Move</button><button className={mode==="rotate"?"on":""} onClick={()=>setMode("rotate")}>⟳ Rotate</button><button className={mode==="scale"?"on":""} onClick={()=>setMode("scale")}>⤢ Scale</button></div></div>
    <div className="viewport" ref={mount}/><div className="status">{message}</div><div className="actions"><button onClick={toggleExplode}>{explode?"Assemble":"✣ Explode View"}</button><button onClick={reset}>⌖ Reset Camera</button><button disabled={!selectedId} onClick={remove}>⌫ Hapus komponen</button></div>
   </section>
   <aside className="side inspector"><label>INSPECTOR</label><h2>Properti komponen</h2>{selected?<><div className="selected">{selected.name}</div><label>Warna / Material</label><div className="color"><input type="color" value={selected.color} onChange={e=>changeColor(e.target.value)}/><span>{selected.color.toUpperCase()}</span></div><label>Dimensi (meter)</label><div className="dims">{["Lebar","Tinggi","Kedalaman"].map((n,i)=><div key={n}>{n}<input type="number" min=".05" step=".05" value={selected.size[i]} onChange={e=>changeSize(i,Number(e.target.value))}/></div>)}</div><p className="warning">Dimensi ini contoh geometri dasar, bukan gambar kerja produksi.</p></>:<p>Pilih komponen untuk mengedit.</p>}<section className="card"><h3>TOOLS</h3><p>Gunakan Move, Rotate, Scale untuk mengubah objek langsung di viewport.</p><p>Explode View memisahkan komponen untuk inspeksi.</p></section><section className="card"><h3>EXPORT</h3><p>Ekspor GLB / OBJ akan ditambahkan pada tahap berikutnya.</p></section></aside>
  </div>
 </main>
}
