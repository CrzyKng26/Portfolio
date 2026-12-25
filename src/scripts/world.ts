import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { stage } from './stage';
import { createGradientAscii, type Background } from './backgrounds/gradient-ascii';

/** The home page's WebGL: an ASCII gradient field behind the hero, and the chrome K mark.
 *  The mark is laid out from DOM anchors (.hero-mark-anchor, .contact-mark-anchor), so it lines up with the
 *  page: centre stage in the hero, then back beside the contact headline. The anchors are measured only on
 *  resize and refresh; every frame works from those numbers and the scroll position, so the WebGL never
 *  forces the browser to recalculate layout mid-frame. */
export function createWorld(host: HTMLElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = true;
  let drawn = false;
  let mark: THREE.Object3D | null = null;
  let modelHeight = 2.63;
  const pointer = new THREE.Vector2();
  const smooth = new THREE.Vector2();
  const overlay = document.createElement('div');
  overlay.className = 'mark-canvas';
  overlay.setAttribute('aria-hidden', 'true');

  // The hero backdrop: a violet sky over a dark horizon. The ramp runs from the rim, through the bright middle of
  // the sky, to its far corners, which stay deep indigo so the type there keeps its contrast.
  const backdrop: Background | null = createGradientAscii(host, {
    colors: ['#5149ea', '#b4bcff', '#74ccff', '#4038d0', '#120f40'],
    shape: 'horizon', characters: ' .:-=+xX0#@', ink: '#c9ff5e', inkMix: .9, cellSize: 22, density: .9, glyphOpacity: 1, glow: .5,
    flicker: .25, softness: .5, scale: 1, flow: .5, speed: .85, gradientOpacity: .5, grain: .06, intro: !reduced,
  });
  if (backdrop) host.dataset.backdrop = 'ascii';

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    host.dataset.model = 'unavailable';
    return () => backdrop?.dispose();
  }
  overlay.append(renderer.domElement);
  host.after(overlay); // inside the page, so later sections can slide over the mark
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
  camera.position.set(0, 0, 7.8);

  // Local procedural studio lighting; no external HDR dependency.
  const environmentCanvas = document.createElement('canvas');
  environmentCanvas.width = 1024; environmentCanvas.height = 512;
  const ctx = environmentCanvas.getContext('2d')!;
  // Chrome needs contrast: a dark room with a faint horizon glow, so the darkest reflection is deep indigo, not black.
  const room = ctx.createLinearGradient(0, 0, 0, 512);
  room.addColorStop(0, '#0e0e20'); room.addColorStop(.46, '#232349'); room.addColorStop(1, '#0a0a16');
  ctx.fillStyle = room; ctx.fillRect(0, 0, 1024, 512);
  const strips = [[90, 10, 100, 430, '#cbd5ff'], [280, 65, 14, 390, '#ffffff'], [370, 0, 160, 512, '#161346'], [550, 20, 55, 420, '#7970ee'], [690, 30, 180, 100, '#ffffff'], [710, 320, 180, 70, '#949dcb'], [960, 0, 8, 512, '#ffffff'], [20, 40, 12, 430, '#ffffff'], [215, 120, 26, 300, '#dfe3ff'], [640, 60, 10, 400, '#ffffff'], [905, 90, 30, 330, '#b9c2ff']] as const;
  for (const [x, y, w, h, color] of strips) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
  const environmentTexture = new THREE.CanvasTexture(environmentCanvas);
  environmentTexture.mapping = THREE.EquirectangularReflectionMapping;
  environmentTexture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(environmentTexture);
  scene.environment = environment.texture;
  const rippleCanvas = document.createElement('canvas'); rippleCanvas.width = 256; rippleCanvas.height = 256;
  const rippleCtx = rippleCanvas.getContext('2d')!; const pixels = rippleCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const value = 128 + 38 * Math.sin(x * .055 + Math.sin(y * .04) * 2) + 20 * Math.sin(y * .09 + x * .025) + 12 * Math.cos(x * .19 - y * .13);
    const i = (y * 256 + x) * 4; pixels.data[i] = value; pixels.data[i + 1] = value; pixels.data[i + 2] = value; pixels.data[i + 3] = 255;
  }
  rippleCtx.putImageData(pixels, 0, 0);
  const ripple = new THREE.CanvasTexture(rippleCanvas); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
  scene.environmentRotation.set(0, .65, .25);
  // The original K finish: liquid chrome with a thin iridescent film.
  const material = new THREE.MeshPhysicalMaterial({ color: '#e0dffc', metalness: 1, roughness: .09, clearcoat: 1, clearcoatRoughness: .08, iridescence: .6, iridescenceIOR: 1.4, iridescenceThicknessRange: [180, 480], envMapIntensity: 1.9, bumpMap: ripple, bumpScale: .18 });
  scene.add(new THREE.HemisphereLight('#aebdff', '#141022', .6));
  const light = new THREE.DirectionalLight('#ffffff', 2); light.position.set(-3, 4, 5); scene.add(light);
  const blue = new THREE.DirectionalLight('#7867ff', 1.5); blue.position.set(4, -2, 3); scene.add(blue);
  new GLTFLoader().load('/models/k-mark.glb', gltf => {
    if (!running) { gltf.scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); return; }
    mark = gltf.scene;
    modelHeight = new THREE.Box3().setFromObject(mark).getSize(new THREE.Vector3()).y;
    mark.traverse(o => { if (o instanceof THREE.Mesh) { const old = o.material; (Array.isArray(old) ? old : [old]).forEach(m => m.dispose()); o.material = material; } });
    scene.add(mark);
    host.dataset.model = 'ready';
  }, undefined, () => { host.dataset.model = 'unavailable'; });

  const hero = document.querySelector<HTMLElement>('.hero');
  const heroStage = document.querySelector<HTMLElement>('.hero-stage');
  const heroAnchor = document.querySelector<HTMLElement>('.hero-mark-anchor');
  const contactAnchor = document.querySelector<HTMLElement>('.contact-mark-anchor');
  // Layout numbers, refreshed on resize / ScrollTrigger refresh only.
  const box = { heroTravel: 0, worksTop: innerHeight, anchor: null as null | { left: number; top: number; width: number; height: number }, contact: null as null | { left: number; docTop: number; width: number; height: number } };
  const measure = () => {
    const scroll = stage.scroll;
    box.worksTop = document.getElementById('works')?.offsetTop ?? innerHeight;
    box.heroTravel = hero && heroStage ? hero.offsetHeight - heroStage.offsetHeight : 0;
    if (heroAnchor && heroStage) {
      // The stage is sticky, so the anchor's place inside it is all that is needed.
      const a = heroAnchor.getBoundingClientRect(), st = heroStage.getBoundingClientRect();
      box.anchor = { left: a.left, top: a.top - st.top, width: a.width, height: a.height };
      // The horizon's crest (17% of the height below its centre) meets the top of the wordmark.
      const word = document.querySelector('.hero-wordmark')?.getBoundingClientRect();
      if (word) backdrop?.setFocus?.({ x: innerWidth / 2, y: word.top - st.top - innerHeight * .14 });
    }
    if (contactAnchor) {
      const c = contactAnchor.getBoundingClientRect();
      box.contact = c.width > 0 ? { left: c.left, docTop: c.top + scroll, width: c.width, height: c.height } : null;
    }
  };

  const move = (e: PointerEvent) => pointer.set(e.clientX / innerWidth - .5, .5 - e.clientY / innerHeight);
  // Quality steps down if the device cannot hold the frame rate (see the check in frame()).
  let quality = 0, slow = 0, counted = 0;
  const resize = () => {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio([dpr, Math.min(dpr, 1.25), 1][quality]);
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    measure();
  };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('resize', resize);
  ScrollTrigger.addEventListener('refresh', resize);
  resize();

  /** Converts a viewport rectangle into the mark's position and scale at z = 0. */
  const place = (left: number, top: number, width: number, height: number) => {
    const frustum = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const unit = frustum / innerHeight;
    return { x: (left + width / 2 - innerWidth / 2) * unit, y: -(top + height / 2 - innerHeight / 2) * unit, scale: height * unit / modelHeight, frustum };
  };

  let shownBackdrop = true, opacity = '', front = false;
  const start = performance.now();
  // Runs on the GSAP ticker, after Lenis has moved the page, so the mark never trails the DOM by a frame.
  const frame = (_time: number, delta: number) => {
    if (!running || document.hidden) return;
    if (quality < 2 && delta < 250) {
      slow += delta; counted++;
      if (counted === 50) { if (slow / counted > 25) { quality++; resize(); } slow = 0; counted = 0; }
    }
    const scroll = stage.scroll;
    const time = reduced ? 0 : (performance.now() - start) / 1000;
    const intro = reduced ? 1 : stage.intro;
    const progress = reduced ? 0 : stage.hero;
    smooth.lerp(pointer, .04);
    const inHero = scroll < box.worksTop + 4;
    if (inHero !== shownBackdrop) {
      shownBackdrop = inHero;
      host.style.visibility = inHero ? 'visible' : 'hidden';
      backdrop?.setActive(inHero);
    }
    let visible = false, nextOpacity = '1', nextFront = false;
    if (mark && inHero && box.anchor) {
      // Hero: arrives with a turn, idles towards the pointer, then spins up and away as the works sheet rises.
      const top = box.anchor.top + Math.min(0, box.heroTravel - scroll);
      const at = place(box.anchor.left, top, box.anchor.width, box.anchor.height);
      const out = THREE.MathUtils.smoothstep(progress, .04, .82);
      mark.scale.setScalar(at.scale * (.5 + .5 * intro) * (1 - out * .4));
      mark.position.set(at.x, at.y + out * .16 * at.frustum + Math.sin(time * .6) * .04 * (1 - out), -(1 - intro) * 2.4);
      mark.rotation.set(
        .10 + smooth.y * .18 + out * .45,
        -.30 + smooth.x * .28 + Math.sin(time * .18) * .13 - (1 - intro) * 2.7 + out * 2.9,
        -.07 + out * .1,
      );
      nextOpacity = Math.min(1, intro * 1.8).toFixed(3);
      visible = true;
    } else if (mark && box.contact) {
      const top = box.contact.docTop - scroll;
      if (top + box.contact.height > -80 && top < innerHeight + 80) {
        // Contact: the mark returns and turns slowly, like an object on a plinth.
        const at = place(box.contact.left, top, box.contact.width, box.contact.height);
        mark.scale.setScalar(at.scale);
        mark.position.set(at.x, at.y + Math.sin(time * .6) * .04, 0);
        mark.rotation.set(.12 + smooth.y * .2, time * .35 + smooth.x * .5 - .3, -.05);
        nextFront = true;
        visible = true;
      }
    }
    // DOM writes only when something changed, so an idle frame never invalidates style.
    if (nextFront !== front) { front = nextFront; overlay.classList.toggle('is-front', front); }
    if (nextOpacity !== opacity) { opacity = nextOpacity; overlay.style.opacity = opacity; }
    if (visible) { renderer.render(scene, camera); drawn = true; }
    else if (drawn) { renderer.clear(); drawn = false; }
  };
  gsap.ticker.add(frame);

  return () => {
    running = false;
    gsap.ticker.remove(frame);
    removeEventListener('pointermove', move); removeEventListener('resize', resize); ScrollTrigger.removeEventListener('refresh', resize);
    mark?.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    material.dispose(); ripple.dispose(); environment.dispose(); environmentTexture.dispose(); pmrem.dispose();
    renderer.dispose(); overlay.remove(); backdrop?.dispose();
  };
}
