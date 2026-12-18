// Menü-Bühne: 3D-Vorschau (Charakter, Waffe, Skin, Emote, Abschlusseffekt) als Hintergrund der Menüs
import * as THREE from 'three';
import { buildCharacter, buildWeapon, animateChar, gripOf } from '../client/models.js';
import { CHAR_BY_ID, EMOTES, EMOTE_BY_ID, emoteIndex } from '../data/cosmetics.js';
import { WEAPONS } from '../shared/weapons.js';
import { FX } from '../client/fx.js';
import { store } from '../client/store.js';

export class Stage {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x1b1713); this.scene.fog = new THREE.Fog(0x1b1713, 9, 26);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60); this.t = 0; this.spin = 0.5; this.dragging = false; this.yaw = -0.45; this.emoteT = 0; this.emote = 0; this.wid = 'vx7'; this.style = 'standard'; this.charId = 'rookie'; this.zoom = 1;
    const hemi = new THREE.HemisphereLight(0xfff0e0, 0x3a2e26, 1.5); const key = new THREE.DirectionalLight(0xfff1de, 2.6); key.position.set(3, 5, 4); const rim = new THREE.DirectionalLight(0xd97757, 2.2); rim.position.set(-4, 3, -3); const rim2 = new THREE.DirectionalLight(0x9bbf3c, 1.0); rim2.position.set(3, 1, -4);
    this.scene.add(hemi, key, rim, rim2);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshStandardMaterial({ color: 0x2b251f, roughness: 0.6, metalness: 0.3 })); floor.rotation.x = -Math.PI / 2; this.scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.78, 64), new THREE.MeshBasicMaterial({ color: 0xd97757, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; this.scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.09, 64), new THREE.MeshBasicMaterial({ color: 0x9bbf3c, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })); ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.01; this.scene.add(ring2);
    // Schwebende Partikel (Staub)
    const n = 80, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 9; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf4efe6, size: 0.03, transparent: true, opacity: 0.35, depthWrite: false })); this.scene.add(this.dust);
    this.group = new THREE.Group(); this.scene.add(this.group); this.fx = new FX(this.scene, { particles: 1 }); this.fx.resize(innerHeight);
    this.rig = null; this.layout(); addEventListener('resize', () => this.layout());
    const cv = gfx.canvas; this.onDown = (e) => { if (!this.active) return; this.dragging = true; this.lx = e.clientX; }; this.onMove = (e) => { if (this.dragging) { this.yaw += (e.clientX - this.lx) * 0.01; this.lx = e.clientX; } }; this.onUp = () => { this.dragging = false; };
    cv.addEventListener('pointerdown', this.onDown); addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp);
  }
  layout() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; const wide = w > 860; this.camera.position.set(wide ? -1.1 : 0, 1.25, 5.6 / this.zoom); this.camera.lookAt(wide ? -1.1 : 0, 0.98, 0); this.group.position.x = wide ? 1.55 : 0; this.camera.updateProjectionMatrix(); }
  /** Cosmetics aus Profil oder Vorschau-Objekt */
  set({ char, wid, style }) {
    if (char) this.charId = char; if (wid) this.wid = wid; if (style) this.style = style; this.rebuild();
  }
  rebuild() {
    if (this.rig) this.group.remove(this.rig.root); const def = CHAR_BY_ID[this.charId] || CHAR_BY_ID.rookie; this.rig = buildCharacter(def, {}); this.rig.root.rotation.y = Math.PI; this.group.add(this.rig.root);
    const w = buildWeapon(this.wid, this.style); w.rotation.y = Math.PI; w.scale.setScalar(0.92); this.rig.hand.add(w); this.rig.weapon = w;
  }
  fromProfile(p) { const wid = p.loadouts[p.loadoutIdx].primary; this.set({ char: p.eq.char, wid, style: p.eq.skins[wid] || 'standard' }); }
  showItem(it, p) {
    if (!it) return; switch (it.type) {
      case 'wskin': this.set({ wid: it.w, style: it.style }); break;
      case 'char': this.set({ char: it.ref }); break;
      case 'emote': this.emote = emoteIndex(it.ref); this.emoteT = 0; this.emoteUntil = this.t + 4; break;
      case 'fx': this.fx.killFx(it.ref, { x: this.group.position.x, y: 0, z: 0 }); break;
      default: break;
    }
    void p;
  }
  update(dt) {
    this.t += dt; if (!this.rig) this.rebuild(); this.fx.update(dt); if (!this.dragging) this.yaw += dt * 0.25 * this.spin;
    this.group.rotation.y = this.yaw; const emote = this.emote && this.t < this.emoteUntil ? this.emote : 0; if (!emote) this.emote = 0; this.emoteT += dt;
    const w = WEAPONS[this.wid]; animateChar(this.rig, { speed: 0, crouch: false, slide: false, air: false, pitch: 0.02, grip: gripOf(w), swing: 0, emote, dead: false, t: this.emoteT + this.t * 0.0 }, dt);
    this.dust.rotation.y += dt * 0.02; this.dust.position.y = Math.sin(this.t * 0.2) * 0.1;
  }
  render() { this.gfx.render({ scene: this.scene, camera: this.camera }, null); }
  dispose() { const cv = this.gfx.canvas; cv.removeEventListener('pointerdown', this.onDown); removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); }
}
void EMOTES; void EMOTE_BY_ID; void store;
