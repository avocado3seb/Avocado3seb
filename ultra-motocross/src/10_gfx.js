// ===================== 10_gfx.js — eigene WebGL-Engine =====================
// Vertexformat (12 Floats): pos3, normal3, farbe3, aux3 (leuchten, Wind/Wippen, Pfützen-Potenzial)
const VSZ = 12;

class MB { // Mesh-Builder
  constructor(maxV) {
    this.maxV = maxV || 60000; this.cap = 2048; this.ic = 4096;
    this.f = new Float32Array(this.cap * VSZ); this.ix = new Uint16Array(this.ic);
    this.nv = 0; this.ni = 0; this.m = null; this.stack = []; this.out = []; this.reset_bounds();
  }
  reset_bounds() { this.mn = [1e9, 1e9, 1e9]; this.mx = [-1e9, -1e9, -1e9]; }
  reset() { this.nv = 0; this.ni = 0; this.m = null; this.stack.length = 0; }
  need(nv, ni) {
    if (this.nv + nv > this.maxV && this.nv > 0 && this.keep !== true) this.flush();
    while (this.nv + nv > this.cap) { this.cap *= 2; const n = new Float32Array(this.cap * VSZ); n.set(this.f); this.f = n; }
    while (this.ni + ni > this.ic) { this.ic *= 2; const n = new Uint16Array(this.ic); n.set(this.ix); this.ix = n; }
  }
  push(m) { this.stack.push(this.m); this.m = this.m ? M4.mul(this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  v(x, y, z, nx, ny, nz, c, em, sw, pd) {
    const m = this.m;
    if (m) {
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      const NX = m[0] * nx + m[4] * ny + m[8] * nz, NY = m[1] * nx + m[5] * ny + m[9] * nz, NZ = m[2] * nx + m[6] * ny + m[10] * nz;
      x = X; y = Y; z = Z; nx = NX; ny = NY; nz = NZ;
    }
    const o = this.nv * VSZ, f = this.f;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = nx; f[o + 4] = ny; f[o + 5] = nz;
    f[o + 6] = c[0]; f[o + 7] = c[1]; f[o + 8] = c[2]; f[o + 9] = em || 0; f[o + 10] = sw || 0; f[o + 11] = pd || 0;
    if (x < this.mn[0]) this.mn[0] = x; if (y < this.mn[1]) this.mn[1] = y; if (z < this.mn[2]) this.mn[2] = z;
    if (x > this.mx[0]) this.mx[0] = x; if (y > this.mx[1]) this.mx[1] = y; if (z > this.mx[2]) this.mx[2] = z;
    return this.nv++;
  }
  tri(a, b, c) { this.ix[this.ni++] = a; this.ix[this.ni++] = b; this.ix[this.ni++] = c; }
  quadI(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // ebenes Viereck aus 4 Punkten; Normale aus Geometrie
  quad(p0, p1, p2, p3, c, em, sw) {
    this.need(4, 6);
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const a = this.v(p0[0], p0[1], p0[2], nx, ny, nz, c, em, sw), b = this.v(p1[0], p1[1], p1[2], nx, ny, nz, c, em, sw),
      cc = this.v(p2[0], p2[1], p2[2], nx, ny, nz, c, em, sw), d = this.v(p3[0], p3[1], p3[2], nx, ny, nz, c, em, sw);
    this.quadI(a, b, cc, d);
  }
  box(cx, cy, cz, sx, sy, sz, c, em, sw) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, em, sw);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, em, sw);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, em, sw);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, em, sw);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, em, sw);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, em, sw);
  }
  // Kegelstumpf entlang Y (y0..y0+h), weiche Normalen
  cyl(cx, y0, cz, r0, r1, h, seg, c, em, sw, cap) {
    this.need((seg + 1) * 2 + 2, seg * 12);
    const base = this.nv, slope = (r0 - r1) / (h || 1);
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), l = Math.hypot(1, slope);
      this.v(cx + ca * r0, y0, cz + sa * r0, ca / l, slope / l, sa / l, c, em, sw);
      this.v(cx + ca * r1, y0 + h, cz + sa * r1, ca / l, slope / l, sa / l, c, em, sw);
    }
    for (let i = 0; i < seg; i++) { const a = base + i * 2; this.tri(a, a + 1, a + 3); this.tri(a, a + 3, a + 2); }
    if (cap !== false) {
      for (const [r, y, ny] of [[r0, y0, -1], [r1, y0 + h, 1]]) {
        if (r <= 0.0001) continue;
        const ctr = this.v(cx, y, cz, 0, ny, 0, c, em, sw), s0 = this.nv;
        for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; this.v(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 0, ny, 0, c, em, sw); }
        for (let i = 0; i < seg; i++) { if (ny > 0) this.tri(ctr, s0 + i + 1, s0 + i); else this.tri(ctr, s0 + i, s0 + i + 1); }
      }
    }
  }
  // Rotationskörper um Y: profil = [[r,y],...]
  lathe(profile, seg, c, em, sw, c2) {
    const np = profile.length; this.need(np * (seg + 1), np * seg * 6);
    const base = this.nv;
    for (let j = 0; j < np; j++) {
      const p = profile[j], q = profile[Math.min(j + 1, np - 1)], o = profile[Math.max(j - 1, 0)];
      const dr = q[0] - o[0], dy = q[1] - o[1]; let nr = dy, ny = -dr; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      const col = c2 && j % 2 ? c2 : c;
      for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); this.v(ca * p[0], p[1], sa * p[0], ca * nr, ny, sa * nr, col, em, sw); }
    }
    for (let j = 0; j < np - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, cc = a + seg + 1, d = cc + 1; this.tri(a, cc, b); this.tri(b, cc, d);
    }
  }
  sphere(cx, cy, cz, rx, ry, rz, seg, rings, c, em, sw, jitter, seed) {
    this.need((seg + 1) * (rings + 1), seg * rings * 6);
    const base = this.nv, r = jitter ? rng(seed || 7) : null;
    const pts = [];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings * Math.PI, st = Math.sin(t), ct = Math.cos(t);
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
        let k = 1; if (jitter) k = 1 + (hash2(i % seg + (seed || 0) * 13, j * 7 + (seed || 0)) - 0.5) * jitter;
        this.v(cx + ca * st * rx * k, cy + ct * ry * k, cz + sa * st * rz * k, ca * st / (rx || 1), ct / (ry || 1), sa * st / (rz || 1), c, em, sw);
      }
    }
    // Normale normalisieren
    for (let k = base; k < this.nv; k++) { const o = k * VSZ; const l = Math.hypot(this.f[o + 3], this.f[o + 4], this.f[o + 5]) || 1; this.f[o + 3] /= l; this.f[o + 4] /= l; this.f[o + 5] /= l; }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, cc = a + seg + 1, d = cc + 1; this.tri(a, cc, b); this.tri(b, cc, d);
    }
  }
  // fertiges Teil (Kopie) für wiederholtes Platzieren
  part() {
    const p = { f: this.f.slice(0, this.nv * VSZ), ix: this.ix.slice(0, this.ni), nv: this.nv, ni: this.ni };
    this.reset(); this.reset_bounds(); return p;
  }
  addPart(p, m, tint, em) {
    this.need(p.nv, p.ni);
    const base = this.nv, f = this.f, s = p.f, o0 = base * VSZ;
    const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6], m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
    for (let i = 0, n = p.nv; i < n; i++) {
      const a = i * VSZ, o = o0 + a, x = s[a], y = s[a + 1], z = s[a + 2], nx = s[a + 3], ny = s[a + 4], nz = s[a + 5];
      f[o] = m0 * x + m4 * y + m8 * z + m12; f[o + 1] = m1 * x + m5 * y + m9 * z + m13; f[o + 2] = m2 * x + m6 * y + m10 * z + m14;
      f[o + 3] = m0 * nx + m4 * ny + m8 * nz; f[o + 4] = m1 * nx + m5 * ny + m9 * nz; f[o + 5] = m2 * nx + m6 * ny + m10 * nz;
      if (tint) { f[o + 6] = s[a + 6] * tint[0]; f[o + 7] = s[a + 7] * tint[1]; f[o + 8] = s[a + 8] * tint[2]; }
      else { f[o + 6] = s[a + 6]; f[o + 7] = s[a + 7]; f[o + 8] = s[a + 8]; }
      f[o + 9] = em != null ? em : s[a + 9]; f[o + 10] = s[a + 10]; f[o + 11] = s[a + 11];
    }
    const ix = this.ix, si = p.ix, oi = this.ni;
    for (let i = 0; i < p.ni; i++) ix[oi + i] = si[i] + base;
    this.nv += p.nv; this.ni += p.ni;
  }
  flush() {
    if (this.nv === 0) return;
    const bs = [(this.mn[0] + this.mx[0]) / 2, (this.mn[1] + this.mx[1]) / 2, (this.mn[2] + this.mx[2]) / 2, 0];
    bs[3] = Math.hypot(this.mx[0] - this.mn[0], this.mx[1] - this.mn[1], this.mx[2] - this.mn[2]) / 2;
    this.out.push(GFX.upload(this.f.subarray(0, this.nv * VSZ), this.ix.subarray(0, this.ni), bs));
    this.nv = 0; this.ni = 0; this.reset_bounds();
  }
  finish() { this.flush(); const o = this.out; this.out = []; return o; }
}

const GFX = (() => {
  let canvas, gl, W = 1, H = 1, aspect = 1, ready = false;
  const P = {};
  const lin = c => [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)];
  const stats = { draws: 0, tris: 0 };
  const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y); }`;
  const PREC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
  const TONE = `
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
vec3 finalize(vec3 c, float expo){ return pow(aces(c*expo),vec3(1.0/2.2)); }`;

  const VS_SOLID = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute vec3 aAux;
uniform mat4 uVP; uniform float uTime; uniform float uWind; uniform float uCrowd;
varying vec3 vCol; varying vec3 vNor; varying vec3 vWP; varying vec3 vAux;
void main(){
  vec3 p=aPos; float amp=aAux.y;
  if(amp>0.0){ float ph=p.x*0.7+p.z*0.9; p.x+=sin(uTime*1.7+ph)*amp*uWind; p.z+=cos(uTime*1.3+ph*1.3)*amp*uWind*0.7; }
  else if(amp<0.0){ float ph=p.x*3.1+p.z*2.3; p.y+=abs(sin(uTime*6.0+ph))*(-amp)*uCrowd; }
  vCol=aCol; vNor=aNor; vWP=p; vAux=aAux;
  gl_Position=uVP*vec4(p,1.0);
}`;
  const FS_SOLID = PREC + NOISE + TONE + `
varying vec3 vCol; varying vec3 vNor; varying vec3 vWP; varying vec3 vAux;
uniform vec3 uCam, uSunDir, uSunCol, uAmbSky, uAmbGnd, uFogCol, uSunFog, uLampCol, uSpotPos, uSpotDir, uSpotCol, uZen;
uniform float uFogDen, uLamp, uWet, uSnow, uDetail, uFlash, uSpot, uExpo, uMetal;
vec3 skyRefl(vec3 r){ float h=clamp(r.y,0.0,1.0); vec3 c=mix(uFogCol,uZen,pow(h,0.5)); float sd=max(dot(r,uSunDir),0.0); c+=uSunCol*pow(sd,48.0)*0.5; return c; }
void main(){
  vec3 N=normalize(vNor);
  vec3 alb=pow(vCol,vec3(2.2));
  vec3 toP=vWP-uCam; float dist=length(toP); vec3 vd=toP/max(dist,0.001);
  float pw=0.0, gloss=0.0;
  if(uDetail>0.0){
    float n1=vn(vWP.xz*2.3), n2=vn(vWP.xz*9.1), n3=vn(vWP.xz*31.0);
    float far=1.0-smoothstep(40.0,160.0,dist);
    float d=n1*0.5+n2*0.3*far+n3*0.2*far+0.5*(1.0-far)*0.0;
    alb*=mix(1.0,0.62+0.76*d,uDetail);
    alb*=1.0-0.38*uWet*uDetail;
    pw=smoothstep(0.55,0.85,vAux.z*uWet*1.5+(n1-0.5)*0.35)*step(0.35,uWet);
    alb=mix(alb,vec3(0.012,0.016,0.02),pw*0.85);
    N=normalize(mix(N,vec3(0.0,1.0,0.0),pw));
    gloss=uWet*0.35*uDetail;
  }
  float sn=uSnow*smoothstep(0.5,0.85,N.y);
  alb=mix(alb,vec3(0.82,0.85,0.9),sn);
  float ndl=max(dot(N,uSunDir),0.0);
  vec3 amb=mix(uAmbGnd,uAmbSky,N.y*0.5+0.5);
  vec3 lit=alb*(uSunCol*ndl+amb);
  lit+=alb*vAux.x*uLamp*uLampCol;
  lit+=alb*uFlash*vec3(0.55,0.6,0.8);
  vec3 V=-vd; vec3 Hh=normalize(uSunDir+V);
  float fres=0.04+0.96*pow(1.0-max(dot(N,V),0.0),5.0);
  float spec=pow(max(dot(N,Hh),0.0),mix(24.0,160.0,pw));
  lit+=uSunCol*spec*(gloss+pw*1.2+uMetal*0.8)*ndl;
  float rf=pw*0.9+uMetal*0.35+gloss*0.25;
  if(rf>0.001){ vec3 rr=reflect(vd,N); lit=mix(lit,skyRefl(rr)*0.9,clamp(rf*(0.25+fres),0.0,1.0)); }
  if(uSpot>0.0){ vec3 L=uSpotPos-vWP; float dl=length(L); L/=dl; float cone=smoothstep(0.78,0.94,dot(-L,uSpotDir)); lit+=alb*uSpotCol*cone*max(dot(N,L),0.15)/(1.0+0.012*dl*dl)*uSpot; }
  float f=1.0-exp(-dist*uFogDen);
  float sa=pow(max(dot(vd,uSunDir),0.0),5.0);
  vec3 fc=mix(uFogCol,uSunFog,sa);
  vec3 col=mix(lit,fc,clamp(f,0.0,1.0));
  gl_FragColor=vec4(finalize(col,uExpo),1.0);
}`;
  const VS_SKY = `attribute vec2 aP; varying vec2 vUV; void main(){ vUV=aP*0.5+0.5; gl_Position=vec4(aP,0.9999,1.0); }`;
  const FS_SKY = PREC + NOISE + TONE + `
varying vec2 vUV;
uniform vec3 uFwd,uRight,uUp,uZen,uHor,uSunDir,uSunCol,uMoonDir,uCloudLit,uCloudDark,uGnd;
uniform float uTan,uAsp,uCloud,uTime,uNight,uFlash,uExpo,uWindX;
float fbm5(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(11.7,3.1); a*=0.5; } return s; }
void main(){
  vec2 nd=vUV*2.0-1.0;
  vec3 d=normalize(uFwd+uRight*nd.x*uTan*uAsp+uUp*nd.y*uTan);
  float h=clamp(d.y,0.0,1.0);
  vec3 col=mix(uHor,uZen,pow(h,0.45));
  if(d.y<0.0) col=mix(uHor,uGnd,clamp(-d.y*6.0,0.0,1.0));
  float sd=max(dot(d,uSunDir),0.0);
  col+=uSunCol*(pow(sd,6.0)*0.18+pow(sd,90.0)*0.55);
  col+=uSunCol*smoothstep(0.99955,0.99985,sd)*14.0*(1.0-uCloud*0.8);
  float md=max(dot(d,uMoonDir),0.0);
  col+=vec3(0.75,0.82,1.0)*smoothstep(0.9993,0.9996,md)*2.5*uNight;
  col+=vec3(0.4,0.5,0.8)*pow(md,40.0)*0.12*uNight;
  if(uNight>0.01 && d.y>0.0){ vec3 g=d*320.0; vec3 q=floor(g); float s=fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5); float rr=length(fract(g)-0.5); col+=vec3(1.0,0.95,0.9)*step(0.9955,s)*smoothstep(0.34,0.0,rr)*uNight*(0.4+0.6*fract(s*57.0))*smoothstep(0.0,0.2,d.y)*(1.0-uCloud*0.8); }
  if(d.y>0.005){
    vec2 p=d.xz/(d.y+0.12)*0.9+vec2(uTime*0.012*uWindX,uTime*0.006);
    float c=fbm5(p);
    float cov=smoothstep(1.02-uCloud*0.75,1.1-uCloud*0.75+0.25,c+0.12);
    cov*=smoothstep(0.0,0.12,d.y);
    float thick=clamp((c-0.4)*2.2,0.0,1.0);
    vec3 cc=mix(uCloudLit,uCloudDark,clamp(thick*0.8+uCloud*0.5,0.0,1.0));
    cc+=uSunCol*pow(sd,12.0)*0.25*(1.0-thick);
    col=mix(col,cc,cov*(0.55+0.45*uCloud));
  }
  col+=uFlash*vec3(0.5,0.55,0.8);
  gl_FragColor=vec4(finalize(col,uExpo),1.0);
}`;
  const VS_POINT = `
attribute vec3 aP; attribute float aS; attribute vec4 aC;
uniform mat4 uVP; uniform float uScale; varying vec4 vC; varying float vHard;
void main(){ vec4 p=uVP*vec4(aP,1.0); gl_Position=p; float s=abs(aS); vHard=aS<0.0?1.0:0.0; gl_PointSize=clamp(s*uScale/max(p.w,0.1),1.0,160.0); vC=aC; }`;
  const FS_POINT = PREC + `
varying vec4 vC; varying float vHard; uniform vec3 uFogCol; uniform float uExpo;
void main(){ vec2 q=gl_PointCoord*2.0-1.0; float d=length(q); if(d>1.0) discard;
  float a=vHard>0.5?smoothstep(1.0,0.8,d):smoothstep(1.0,0.0,d);
  vec3 c=pow(vC.rgb,vec3(1.0/2.2)); gl_FragColor=vec4(c,vC.a*a); }`;
  const VS_DECAL = `
attribute vec3 aP; attribute vec2 aUV; attribute vec4 aC;
uniform mat4 uVP; varying vec2 vUV; varying vec4 vC; varying vec3 vWP;
void main(){ vUV=aUV; vC=aC; vWP=aP; gl_Position=uVP*vec4(aP,1.0); }`;
  const FS_DECAL = PREC + TONE + `
varying vec2 vUV; varying vec4 vC; varying vec3 vWP;
uniform vec3 uCam, uFogCol; uniform float uFogDen, uExpo, uMode;
void main(){
  float a=vC.a;
  if(uMode<0.5){ float d=length(vUV*2.0-1.0); a*=smoothstep(1.0,0.2,d); }
  else { a*=smoothstep(0.0,0.35,vUV.x)*smoothstep(1.0,0.65,vUV.x); }
  float dist=length(vWP-uCam); float f=1.0-exp(-dist*uFogDen);
  vec3 c=mix(pow(vC.rgb,vec3(1.0/2.2)),pow(uFogCol,vec3(1.0/2.2)),clamp(f,0.0,1.0)*0.8);
  gl_FragColor=vec4(c,a*(1.0-clamp(f,0.0,0.9)));
}`;
  const VS_LINE = `attribute vec3 aP; attribute float aA; uniform mat4 uVP; varying float vA; void main(){ vA=aA; gl_Position=uVP*vec4(aP,1.0); }`;
  const FS_LINE = PREC + `varying float vA; uniform vec4 uCol; void main(){ gl_FragColor=vec4(uCol.rgb,uCol.a*vA); }`;
  const VS_POST = `attribute vec2 aP; varying vec2 vUV; void main(){ vUV=aP*0.5+0.5; gl_Position=vec4(aP,0.0,1.0); }`;
  const FS_POST = PREC + `
varying vec2 vUV; uniform vec2 uSun; uniform float uRay, uAsp, uFlash, uTime, uVig; uniform vec3 uRayCol;
void main(){
  vec2 p=vUV-uSun; p.x*=uAsp; float d=length(p); float ang=atan(p.y,p.x);
  float streak=0.5+0.5*sin(ang*17.0+uTime*0.05)*sin(ang*7.0-uTime*0.03+2.0)+0.25*sin(ang*41.0);
  float r=uRay*(exp(-d*2.4)*(0.25+0.75*streak))+uRay*exp(-d*9.0)*0.5;
  vec2 q=vUV*2.0-1.0; float vg=smoothstep(0.55,1.45,length(q*vec2(0.9,1.0)))*uVig;
  vec3 col=uRayCol*r+vec3(0.8,0.85,1.0)*uFlash*0.25;
  gl_FragColor=vec4(col,clamp(vg,0.0,1.0));
}`;

  function compile(name, vs, fs, attrs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    const u = {}, re = /uniform\s+\w+\s+([^;]+);/g; let m;
    const src = vs + '\n' + fs;
    while ((m = re.exec(src))) m[1].split(',').forEach(n => { n = n.trim(); if (n && !(n in u)) u[n] = gl.getUniformLocation(p, n); });
    P[name] = { p, u, n: attrs.length };
  }

  const api = {
    get gl() { return gl; }, get canvas() { return canvas; }, get W() { return W; }, get H() { return H; }, get aspect() { return aspect; }, stats, lin,
    init(cv) {
      canvas = cv;
      const opt = { antialias: Settings.aa, alpha: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false };
      gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
      if (!gl) throw new Error('WebGL nicht verfügbar');
      compile('solid', VS_SOLID, FS_SOLID, ['aPos', 'aNor', 'aCol', 'aAux']);
      compile('sky', VS_SKY, FS_SKY, ['aP']);
      compile('point', VS_POINT, FS_POINT, ['aP', 'aS', 'aC']);
      compile('decal', VS_DECAL, FS_DECAL, ['aP', 'aUV', 'aC']);
      compile('line', VS_LINE, FS_LINE, ['aP', 'aA']);
      compile('post', VS_POST, FS_POST, ['aP']);
      api.quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, api.quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      api.ptBuf = gl.createBuffer(); api.lnBuf = gl.createBuffer(); api.dcBuf = gl.createBuffer(); api.dcBuf2 = gl.createBuffer();
      ready = true; api.resize();
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, Settings.quality === 'ultra' ? 2 : 1.5);
      let sc = Settings.resScale * dpr;
      const cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
      W = Math.max(2, Math.round(cw * sc)); H = Math.max(2, Math.round(ch * sc));
      const mx = 2560; if (W > mx) { H = Math.round(H * mx / W); W = mx; }
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      aspect = W / H; gl.viewport(0, 0, W, H);
    },
    upload(f32, ix, bs) {
      const vbo = gl.createBuffer(), ibo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, f32, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
      return { vbo, ibo, n: ix.length, bs: bs || null };
    },
    makeDyn(maxV) {
      const vbo = gl.createBuffer(), ibo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, maxV * VSZ * 4, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, maxV * 3 * 2, gl.DYNAMIC_DRAW);
      return { vbo, ibo, n: 0, maxV, bs: null };
    },
    uploadDyn(d, mb) {
      const nv = Math.min(mb.nv, d.maxV), ni = Math.min(mb.ni, d.maxV * 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mb.f.subarray(0, nv * VSZ));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, d.ibo); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, mb.ix.subarray(0, ni));
      d.n = nv < mb.nv ? 0 : ni;
    },
    freeMesh(m) { if (!m) return; gl.deleteBuffer(m.vbo); gl.deleteBuffer(m.ibo); },
    begin(env, cam) {
      // Kamera + Umgebung für den Frame
      const proj = M4.persp(cam.fov * DEG, aspect, cam.near || 0.15, cam.far || 6000);
      const view = M4.look(cam.pos, cam.target, cam.up || [0, 1, 0]);
      const vp = M4.mul(proj, view);
      api.fr = { env, cam, vp, planes: M4.planes(vp), time: env.time, scale: H / (2 * Math.tan(cam.fov * DEG / 2)) };
      let fx = cam.target[0] - cam.pos[0], fy = cam.target[1] - cam.pos[1], fz = cam.target[2] - cam.pos[2];
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      let rx = fy * 0 - fz * 1 * 0, rz = 0; // right = fwd × up
      const up = cam.up || [0, 1, 0];
      let r0 = fy * up[2] - fz * up[1], r1 = fz * up[0] - fx * up[2], r2 = fx * up[1] - fy * up[0]; const rl = Math.hypot(r0, r1, r2) || 1; r0 /= rl; r1 /= rl; r2 /= rl;
      const u0 = r1 * fz - r2 * fy, u1 = r2 * fx - r0 * fz, u2 = r0 * fy - r1 * fx;
      api.fr.fwd = [fx, fy, fz]; api.fr.right = [r0, r1, r2]; api.fr.upv = [u0, u1, u2];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      stats.draws = 0; stats.tris = 0;
    },
    sky() {
      const { env, fwd, right, upv } = api.fr, p = P.sky; gl.useProgram(p.p); const u = p.u;
      gl.disable(gl.DEPTH_TEST);
      gl.uniform3fv(u.uFwd, fwd); gl.uniform3fv(u.uRight, right); gl.uniform3fv(u.uUp, upv);
      gl.uniform1f(u.uTan, Math.tan(api.fr.cam.fov * DEG / 2)); gl.uniform1f(u.uAsp, aspect);
      gl.uniform3fv(u.uZen, lin(env.zen)); gl.uniform3fv(u.uHor, lin(env.hor)); gl.uniform3fv(u.uGnd, lin(env.gnd));
      gl.uniform3fv(u.uSunDir, env.sunDir); gl.uniform3fv(u.uSunCol, env.sunCol); gl.uniform3fv(u.uMoonDir, env.moonDir);
      gl.uniform3fv(u.uCloudLit, lin(env.cloudLit)); gl.uniform3fv(u.uCloudDark, lin(env.cloudDark));
      gl.uniform1f(u.uCloud, env.cloud); gl.uniform1f(u.uTime, env.time); gl.uniform1f(u.uNight, env.night);
      gl.uniform1f(u.uFlash, env.flash); gl.uniform1f(u.uExpo, env.expo); gl.uniform1f(u.uWindX, 1 + env.wind * 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, api.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    },
    useSolid(o) {
      o = o || {};
      const { env, cam, vp } = api.fr, p = P.solid, u = p.u; gl.useProgram(p.p);
      gl.uniformMatrix4fv(u.uVP, false, vp);
      gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uSunDir, env.sunDir); gl.uniform3fv(u.uSunCol, env.sunColL);
      gl.uniform3fv(u.uAmbSky, env.ambSkyL); gl.uniform3fv(u.uAmbGnd, env.ambGndL);
      gl.uniform3fv(u.uFogCol, lin(env.fogCol)); gl.uniform3fv(u.uSunFog, env.sunFogL); gl.uniform3fv(u.uZen, lin(env.zen));
      gl.uniform3fv(u.uLampCol, env.lampCol); gl.uniform1f(u.uLamp, env.lamp);
      gl.uniform1f(u.uFogDen, o.fog != null ? o.fog : env.fogDen);
      gl.uniform1f(u.uWet, o.wet != null ? o.wet : env.wet); gl.uniform1f(u.uSnow, o.snow != null ? o.snow : env.snow);
      gl.uniform1f(u.uDetail, o.detail != null ? (Settings.detail ? o.detail : o.detail * 0.35) : 0);
      gl.uniform1f(u.uFlash, env.flash); gl.uniform1f(u.uExpo, env.expo); gl.uniform1f(u.uMetal, o.metal || 0);
      gl.uniform1f(u.uTime, env.time); gl.uniform1f(u.uWind, env.wind * 0.7 + 0.15); gl.uniform1f(u.uCrowd, env.crowd || 0.12);
      const sp = o.spot;
      if (sp) { gl.uniform1f(u.uSpot, sp.k); gl.uniform3fv(u.uSpotPos, sp.pos); gl.uniform3fv(u.uSpotDir, sp.dir); gl.uniform3fv(u.uSpotCol, sp.col); }
      else gl.uniform1f(u.uSpot, 0);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    },
    drawMesh(m, cull) {
      if (!m || !m.n) return;
      if (cull && m.bs && !sphereVisible(api.fr.planes, m.bs[0], m.bs[1], m.bs[2], m.bs[3])) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
      const S = VSZ * 4;
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, S, 36);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      stats.draws++; stats.tris += m.n / 3;
    },
    // Punkt-Sprites: data = Float32Array [x,y,z,size,r,g,b,a]*n
    points(data, n) {
      if (!n) return;
      const { vp, scale } = api.fr, p = P.point, u = p.u; gl.useProgram(p.p);
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uScale, scale);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, api.ptBuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 8), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.depthMask(true); gl.disable(gl.BLEND); stats.draws++;
    },
    // Decals: data = Float32Array [x,y,z,u,v,r,g,b,a]*4 pro Quad; ix = Uint16Array
    decals(data, nv, ix, ni, mode, buf) {
      if (!ni) return;
      const { vp, cam, env } = api.fr, p = P.decal, u = p.u; gl.useProgram(p.p);
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uFogCol, lin(env.fogCol));
      gl.uniform1f(u.uFogDen, env.fogDen); gl.uniform1f(u.uExpo, env.expo); gl.uniform1f(u.uMode, mode);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
      if (!api.dcIx) api.dcIx = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf || api.dcBuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, nv * 9), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, api.dcIx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix.subarray(0, ni), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20);
      gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND); stats.draws++;
    },
    lines(data, n, col) { // data [x,y,z,a]*n (Paare)
      if (!n) return;
      const { vp } = api.fr, p = P.line, u = p.u; gl.useProgram(p.p);
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4fv(u.uCol, col);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, api.lnBuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 4), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.LINES, 0, n);
      gl.depthMask(true); gl.disable(gl.BLEND); stats.draws++;
    },
    post(o) { // Sonnenstrahlen / Blitz / Vignette (additiv bzw. alpha)
      const p = P.post, u = p.u; gl.useProgram(p.p); gl.disable(gl.DEPTH_TEST);
      gl.uniform2fv(u.uSun, o.sun); gl.uniform1f(u.uRay, o.ray); gl.uniform1f(u.uAsp, aspect); gl.uniform1f(u.uFlash, o.flash);
      gl.uniform1f(u.uTime, o.time); gl.uniform1f(u.uVig, o.vig); gl.uniform3fv(u.uRayCol, o.rayCol);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, api.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    },
    project(x, y, z) { // -> [sx,sy,w] in 0..1
      const m = api.fr.vp, cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      return [cx / cw * 0.5 + 0.5, cy / cw * 0.5 + 0.5, cw];
    },
    screenshot() { return canvas.toDataURL('image/png'); }
  };
  return api;
})();

// ===== Umgebung (Tageszeit + Wetter) =====
function computeEnv(tod, wx, time) {
  const el = Math.sin((tod - 6) / 24 * TAU) * 62 * DEG, az = ((tod - 6) / 12) * Math.PI + 0.6;
  const sunDir = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  const se = Math.sin(el);
  const day = sstep(-0.12, 0.28, se), dusk = Math.exp(-Math.pow((se - 0.03) / 0.16, 2)); // 0..1, Abendrot
  const night = 1 - sstep(-0.22, 0.05, se);
  const cloud = wx.cloud, over = clamp(cloud * 0.9 + wx.rain * 0.5 + wx.fog * 0.3 + wx.storm * 0.4, 0, 1);
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  let zen = mixc([0.012, 0.02, 0.06], [0.16, 0.36, 0.78], day);
  let hor = mixc([0.03, 0.05, 0.11], [0.64, 0.78, 0.93], day);
  hor = mixc(hor, [1.0, 0.55, 0.3], dusk * 0.7 * (1 - over * 0.5));
  zen = mixc(zen, [0.35, 0.28, 0.45], dusk * 0.3);
  const grey = mixc([0.04, 0.045, 0.06], [0.58, 0.61, 0.65], day);
  zen = mixc(zen, grey.map(v => v * 0.85), over * 0.85);
  hor = mixc(hor, grey, over * 0.8);
  if (wx.sand > 0) { hor = mixc(hor, [0.78, 0.6, 0.36].map(v => v * (0.25 + 0.75 * day)), wx.sand * 0.85); zen = mixc(zen, [0.62, 0.45, 0.28].map(v => v * (0.25 + 0.75 * day)), wx.sand * 0.7); }
  if (wx.snow > 0.5) { hor = mixc(hor, [0.78, 0.82, 0.88].map(v => v * (0.2 + 0.8 * day)), 0.5); }
  let sunI = (0.1 + 1.25 * day) * (1 - over * 0.78);
  let sunDirF = sunDir, sunColB = mixc([1.0, 0.95, 0.85], [1.0, 0.5, 0.2], dusk);
  if (night > 0.6) { // Mond übernimmt
    sunDirF = [-sunDir[0], Math.max(0.25, -sunDir[1]), -sunDir[2]]; const l = Math.hypot(...sunDirF); sunDirF = sunDirF.map(v => v / l);
    sunColB = [0.45, 0.55, 0.9]; sunI = 0.36 * (1 - over * 0.3) * night;
  } else if (night > 0) { sunI = Math.max(sunI, 0.1); }
  const sunCol = sunColB.map(v => v * sunI);
  const ambDay = mixc([0.1, 0.12, 0.21], [0.34, 0.4, 0.5], day);
  const ambSky = ambDay.map((v, i) => v * (1 - over * 0.2) + (over * 0.1) * (0.2 + day) + dusk * [0.1, 0.06, 0.04][i]);
  const ambGnd = ambDay.map((v, i) => v * [0.55, 0.5, 0.42][i] * (1 + day * 0.4));
  let fogDen = 0.0042 + wx.fog * 0.016 + wx.rain * 0.0032 + wx.storm * 0.0022 + wx.sand * 0.02 + wx.snow * 0.0045;
  const flash = wx.flash || 0;
  const fogCol = mixc(hor, [hor[0] * 0.8, hor[1] * 0.8, hor[2] * 0.8], 0.0);
  const lamp = (wx.lampsOn != null ? wx.lampsOn : night) * 1.0;
  const e = {
    time, tod, sunDir: sunDirF, moonDir: [-sunDir[0], -sunDir[1], -sunDir[2]], se, day, night, dusk,
    zen, hor, gnd: mixc(hor, [hor[0] * 0.5, hor[1] * 0.5, hor[2] * 0.5], 0.7), fogCol, fogDen: fogDen * (wx.indoor ? 0.55 : 1),
    sunCol: GFX.lin(sunCol), sunColL: GFX.lin(sunCol).map(v => v), ambSkyL: GFX.lin(ambSky).map(v => v * 1.0), ambGndL: GFX.lin(ambGnd),
    sunFogL: GFX.lin(mixc(hor, sunColB, 0.55)).map(v => v * (0.5 + sunI * 0.5)),
    cloud: clamp(cloud + wx.rain * 0.3 + wx.storm * 0.3, 0, 1), flash, wet: wx.wet || 0, snow: wx.snowAcc || 0, wind: wx.wind || 0,
    cloudLit: mixc([0.05, 0.06, 0.1], mixc([1, 0.97, 0.94], [1, 0.62, 0.4], dusk), day), cloudDark: mixc([0.02, 0.025, 0.04], [0.42, 0.45, 0.5], day),
    lamp, lampCol: GFX.lin([1.0, 0.88, 0.66]).map(v => v * 1.6), expo: wx.expo || 1.0, crowd: 0.14
  };
  e.sunCol = e.sunColL; // zusätzlich als lineare Farbe für Himmel/Sonne
  return e;
}
