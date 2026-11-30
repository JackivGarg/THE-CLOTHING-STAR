import * as THREE from 'three';
import {garmentFits, garmentLayout} from './garment-fits';

export type RackAsset = {brand_slug: string; brand: string; image_url: string; title: string; product_id: string};
export type RackPiece = {category?: string; colour?: string | null; sleeveless?: boolean; asset?: RackAsset};

const palette: Record<string, string> = {
  black:'#34323a', charcoal:'#45464c', white:'#e5dfd4', cream:'#dcd0b8', beige:'#c3ae91',
  pink:'#bc8b97', red:'#a74740', maroon:'#793b48', green:'#63735c', olive:'#737255',
  blue:'#677c98', navy:'#3a465f', grey:'#898787', gray:'#898787', brown:'#93735d',
  purple:'#796384', yellow:'#b79c5a', orange:'#bd7a56', indigo:'#505f7d',
};

function garmentTexture(piece: RackPiece) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 540;
  const ctx = canvas.getContext('2d')!;
  const category = piece.category ?? 'unknown';
  const name = piece.colour?.toLowerCase().trim() ?? '';
  const colour = palette[name] ?? palette[name.split(/[-/]/,1)[0]] ?? '#918a82';
  const pants = /^(jeans|trousers|shorts)$/.test(category);
  const long = /^(hoodie|sweatshirt|sweater|jacket)$/.test(category);
  const hood = 'M169 110Q153 24 228 20Q309 23 298 113L260 147H203Z';
  const tee = 'M168 83Q234 120 302 83L363 111L440 204Q417 235 381 241L342 196L350 443Q242 459 126 442L132 196L92 240Q56 233 30 203L104 111Z';
  const sleeves = 'M166 84Q238 116 303 84L353 107Q383 132 395 193L451 397L390 415L342 267L350 466Q241 483 126 465L134 267L85 415L27 398L82 194Q93 134 111 113Z';
  const vest = 'M164 75Q235 170 302 75L332 86Q320 148 360 202L351 445Q238 464 127 445L116 202Q155 150 133 87Z';
  const skirt = 'M143 68Q238 53 333 68L394 359Q239 395 79 359Z';
  const trousers = category === 'shorts'
    ? 'M117 66Q238 55 358 66L380 316L267 323L236 221L206 322L91 315Z'
    : 'M117 66Q238 55 358 66L381 512L266 521L236 291L206 520L90 511Z';
  const silhouettes: Record<string, string> = {
    vest, skirt,
    unknown:'M113 179L237 122L364 179V385Q364 402 348 402H129Q113 402 113 385Z',
    cap:'M53 286Q54 139 221 139Q335 141 352 260Q451 264 442 311Q389 351 269 326Q194 313 53 325Z',
    bag:'M118 183Q118 74 236 74Q350 74 350 183L387 185L393 462L83 462L88 185Z M142 185H326Q322 98 236 101Q150 101 142 185Z',
    dress:'M151 66Q237 111 319 66L347 139L304 238L393 487Q240 529 79 487L167 240L121 137Z',
    socks:'M81 83H200L195 297Q202 321 246 341Q283 358 285 391Q285 442 201 438L101 418Q72 408 76 362Z M262 80H382L375 282Q380 304 416 319Q461 344 458 377Q453 422 388 415L299 401Q253 391 258 352Z',
    scarf:'M85 68Q203 30 310 82L401 489L321 515L242 140Q209 110 165 127L119 505L40 492Z',
    pendant:'M128 72Q237 293 351 72L360 80Q287 264 249 292L249 321L289 358L250 414L203 358L230 322L232 293Q185 259 119 80Z',
    gift_card:'M72 194Q72 178 88 178H395Q410 178 410 194V352Q410 367 395 367H88Q72 367 72 352Z',
    accessory:'M101 175Q235 71 369 175L336 394Q234 443 132 394Z',
  };
  const draw = (shape: string, shade = colour, deep = false) => {
    const path = new Path2D(shape);
    ctx.save();
    ctx.clip(path,'evenodd');
    ctx.fillStyle = shade;
    ctx.fillRect(0,0,480,540);
    const folds = ctx.createLinearGradient(70,0,420,50);
    folds.addColorStop(0,'#0005');
    folds.addColorStop(.18,'#fff1');
    folds.addColorStop(.31,'#0002');
    folds.addColorStop(.52,'#fff2');
    folds.addColorStop(.77,'#0002');
    folds.addColorStop(.87,'#fff1');
    folds.addColorStop(1,'#0005');
    ctx.fillStyle = folds;
    ctx.fillRect(0,0,480,540);
    const light = ctx.createLinearGradient(0,10,0,520);
    light.addColorStop(0,deep ? '#0009' : '#fff2');
    light.addColorStop(.38,'#0000');
    light.addColorStop(1,'#0004');
    ctx.fillStyle = light;
    ctx.fillRect(0,0,480,540);
    for (let row=0;row<540;row+=3) {
      ctx.fillStyle = row % 2 ? '#fff0' : '#ffffff06';
      ctx.fillRect(0,row,480,1);
    }
    ctx.strokeStyle = '#0004';
    ctx.lineWidth = 3;
    ctx.stroke(path);
    ctx.restore();
  };
  if (category === 'hoodie') draw(hood,colour,true);
  draw(pants ? trousers : piece.sleeveless ? vest : silhouettes[category] ?? (long ? sleeves : tee));
  ctx.strokeStyle = '#0004';
  ctx.lineWidth = 3;
  if (pants) {
    ctx.stroke(new Path2D('M117 83Q235 78 358 84 M237 87L237 186Q237 209 220 218 M148 87Q150 120 117 140 M325 88Q321 122 357 142'));
    ctx.fillStyle = '#ded5bb';
    ctx.fillRect(232,88,6,6);
  } else if (category === 'hoodie') {
    draw('M177 312Q236 321 300 312L326 383Q241 405 153 382Z',colour,true);
    ctx.strokeStyle = '#e7dfc791';
    ctx.stroke(new Path2D('M211 110L206 242 M263 110L269 246'));
  } else if (category === 'jacket' || category === 'shirt') {
    ctx.stroke(new Path2D('M236 107L236 440 M190 99L194 158L235 121L276 158L281 99'));
  } else if (!silhouettes[category]) {
    ctx.stroke(new Path2D('M170 86Q236 126 300 86'));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function barBetween(start: THREE.Vector3, end: THREE.Vector3, radius: number, material: THREE.Material) {
  const segment = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,start.distanceTo(end),12),material);
  segment.position.copy(start).lerp(end,.5);
  segment.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize());
  return segment;
}

export function mountRack(host: HTMLDivElement, pieces: RackPiece[], position: () => number, onCanvas: (ready: boolean) => void) {
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden','true');
  host.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(34,1,.1,30);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff1df','#6c6058',2.5));
  const light = new THREE.DirectionalLight('#fff1de',2.75);
  light.position.set(-3,6,4);
  scene.add(light);
  const stand = new THREE.Group();
  stand.name = 'Diagonal garment rail';
  scene.add(stand);
  const spacing = 1.2, depth = .64;
  const steel = new THREE.MeshStandardMaterial({color:'#79736b',metalness:.28,roughness:.36});
  const wood = new THREE.MeshStandardMaterial({color:'#9a603e',roughness:.44});
  const railStart = new THREE.Vector3(-2.7,3.05,1.4);
  const railEnd = new THREE.Vector3((pieces.length+2)*spacing,3.05,-(pieces.length+2)*depth);
  stand.add(barBetween(railStart,railEnd,.033,steel));
  const hookGeometry = new THREE.TorusGeometry(.084,.012,8,22,Math.PI*1.57);
  const clipGeometry = new THREE.BoxGeometry(.098,.115,.058);
  const planeGeometry = new THREE.PlaneGeometry(1,1);
  const shoulder = new THREE.Shape();
  shoulder.moveTo(-.57,0);
  shoulder.lineTo(0,.235);
  shoulder.lineTo(.57,0);
  shoulder.quadraticCurveTo(.56,-.065,.49,-.062);
  shoulder.lineTo(0,.16);
  shoulder.lineTo(-.49,-.062);
  shoulder.quadraticCurveTo(-.56,-.065,-.57,0);
  const shoulderGeometry = new THREE.ExtrudeGeometry(shoulder,{depth:.038,bevelEnabled:true,bevelSize:.014,bevelThickness:.012,bevelSegments:2});
  const garments: THREE.Group[] = [];
  const textures = new Set<THREE.Texture>();
  const loader = new THREE.TextureLoader();
  let disposed = false;
  let raf = 0;
  let visible = true;
  let lost = false;
  function wake() {
    if (!disposed && !lost && !document.hidden && visible && !raf) raf = requestAnimationFrame(render);
  }
  const frameColour = new THREE.Color('#b5aaa0');
  const original = new THREE.Color();
  const photoMaterials: THREE.MeshBasicMaterial[] = [];
  pieces.forEach((piece,index) => {
    const group = new THREE.Group();
    group.position.set(index*spacing,0,-index*depth);
    garments.push(group);
    stand.add(group);
    const bottom = /^(jeans|trousers|shorts|skirt)$/.test(piece.category ?? '');
    const coord = piece.category === 'co_ord';
    const hook = new THREE.Mesh(hookGeometry,steel);
    hook.position.set(0,3.02,-.021);
    hook.rotation.z = -.7;
    group.add(hook);
    group.add(barBetween(new THREE.Vector3(0,2.99,0),new THREE.Vector3(0,2.79,0),.011,steel));
    if (bottom || coord) {
      const y = coord ? 1.66 : 2.72;
      group.add(barBetween(new THREE.Vector3(-.54,y,0),new THREE.Vector3(.54,y,0),.027,wood));
      for (const x of [-.35,.35]) {
        const clip = new THREE.Mesh(clipGeometry,steel);
        clip.position.set(x,y-.04,.028);
        group.add(clip);
      }
    }
    if (!bottom) {
      const hanger = new THREE.Mesh(shoulderGeometry,wood);
      hanger.position.set(0,2.56,0);
      group.add(hanger);
    }
    const fabric = garmentTexture(piece);
    textures.add(fabric);
    const material = new THREE.MeshBasicMaterial({map:fabric,transparent:true,alphaTest:.35,side:THREE.DoubleSide});
    photoMaterials.push(material);
    const garment = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(planeGeometry,material);
    garment.position.set(0,1.67,.05);
    garment.scale.set(2.24,2.64,1);
    group.add(garment);
    if (coord) {
      const second = garmentTexture({...piece,category:'trousers'});
      textures.add(second);
      const lower = new THREE.Mesh(planeGeometry,new THREE.MeshBasicMaterial({map:second,transparent:true,alphaTest:.35}));
      garment.position.set(-.08,2,.09);
      garment.scale.set(1.73,1.65,1);
      lower.position.set(.13,.94,.032);
      lower.scale.set(1.69,1.8,1);
      group.add(lower);
    }
    const asset = piece.asset;
    const fit = asset && garmentFits[asset.brand_slug];
    if (!asset || !fit) return;
    loader.load(asset.image_url, texture => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.add(texture);
      const {scale} = garmentLayout(fit);
      const shape = new THREE.Shape(fit.outline.map(([x,y]) =>
        new THREE.Vector2((x-fit.collar[0])*scale,(fit.collar[1]-y)*scale)
      ));
      const geometry = new THREE.ShapeGeometry(shape);
      const {position,uv} = geometry.attributes;
      for (let vertex=0;vertex<position.count;vertex++) {
        uv.setXY(vertex,(position.getX(vertex)/scale+fit.collar[0])/fit.size[0],
          1-(fit.collar[1]-position.getY(vertex)/scale)/fit.size[1]);
      }
      garment.geometry = geometry;
      garment.position.set(0,2.63,.05);
      garment.scale.setScalar(1.11);
      garment.rotation.z = fit.angle ?? 0;
      material.map = texture;
      material.needsUpdate = true;
      textures.delete(fabric);
      fabric.dispose();
      wake();
    },undefined,() => {});
  });
  function render() {
    raf = 0;
    if (disposed || lost || !visible || document.hidden) return;
    const focus = position();
    const narrow = camera.aspect < 1.32;
    camera.position.set(focus*spacing + .18,2.03,5.35-focus*depth+(narrow?.28:0));
    camera.lookAt(focus*spacing+(narrow?.28:.58),1.63,-focus*depth);
    for (const [index,group] of garments.entries()) {
      const delta = index-focus;
      group.visible = delta > -1 && delta < 4.6;
      group.rotation.y = -.12 - Math.min(1.05,Math.abs(delta)*.34);
      group.rotation.z = Math.sin(delta*1.9)*.048;
      photoMaterials[index].color.copy(original).lerp(frameColour,Math.min(.65,Math.abs(delta)*.18));
    }
    renderer.render(scene,camera);
  }
  function resize() {
    const {width,height} = host.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width/height;
    camera.fov = width < 490 ? 41 : 34;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,width < 570 ? 1.25 : 1.55));
    renderer.setSize(width,height,false);
    wake();
  }
  function lose(event: Event) {
    event.preventDefault();
    lost = true;
    onCanvas(false);
  }
  function restore() {
    lost = false;
    onCanvas(true);
    wake();
  }
  const intersection = new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; wake();});
  const size = new ResizeObserver(resize);
  intersection.observe(host);
  size.observe(host);
  renderer.domElement.addEventListener('webglcontextlost',lose);
  renderer.domElement.addEventListener('webglcontextrestored',restore);
  document.addEventListener('visibilitychange',wake);
  resize();
  return {
    wake,
    setTheme(dark: boolean) {
      steel.color.set(dark ? '#a9a59d' : '#79736b');
      wood.color.set(dark ? '#9e7254' : '#9a603e');
      frameColour.set(dark ? '#a7a4a6' : '#b5aaa0');
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      intersection.disconnect();
      size.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost',lose);
      renderer.domElement.removeEventListener('webglcontextrestored',restore);
      document.removeEventListener('visibilitychange',wake);
      const geometries = new Set<THREE.BufferGeometry>([planeGeometry]);
      const materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          for (const entry of [object.material].flat()) materials.add(entry);
        }
      });
      for (const entry of geometries) entry.dispose();
      for (const entry of materials) entry.dispose();
      for (const texture of textures) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
