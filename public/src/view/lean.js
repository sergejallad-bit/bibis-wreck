// The lightest graphics, for old phones. Same city, same cars, same light, but the sums behind them are short: no little picture of
// the sky is looked up, no normal maps, one shadow lookup, and the picture goes to the screen in a single step.
// Materials know that they are drawn the short way because the shadows are then of the basic type, which three.js writes into every shader.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Write #ifdef LEAN in shader code as `#ifdef ${LEAN}`. */
export const LEAN = 'SHADOWMAP_TYPE_BASIC';
/** What is drawn now: on, or not. built: the city itself was made for an old phone when the page loaded, without small mouldings and with smaller pictures. near: up to here a car shows every detail. */
export const lean = { on: false, built: false, near: 34 };

const same = v => Object.assign(v, { clone: () => v });
/** The light of the whole sky in three colours: from above, from the side, from below. Painted by Sky.bake(). */
export const air = { up: same(new THREE.Vector3()), side: same(new THREE.Vector3()), down: same(new THREE.Vector3()) };
for (const k of ['standard', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, { uAirU: { value: air.up }, uAirS: { value: air.side }, uAirD: { value: air.down } });

const C = THREE.ShaderChunk, instead = (chunk, from, to) => { if (!C[chunk].includes(from)) throw new Error('three.js changed: ' + chunk); C[chunk] = C[chunk].replace(from, to); };
C.envmap_physical_pars_fragment = `#ifdef ${LEAN}
  uniform vec3 uAirU, uAirS, uAirD;
  vec3 airAt(float y) { return y > 0. ? mix(uAirS, uAirU, y) : mix(uAirS, uAirD, min(1., -y * 1.6)); }
  vec3 getIBLIrradiance(const in vec3 normal) { return PI * airAt(inverseTransformDirection(normal, viewMatrix).y) * envMapIntensity; }
  vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) { float y = inverseTransformDirection(mix(reflect(-viewDir, normal), normal, roughness * roughness), viewMatrix).y; return airAt(mix(clamp(y * 3., -1., 1.), y, roughness)) * envMapIntensity; }
#else
${C.envmap_physical_pars_fragment}
#endif`;
C.normal_fragment_maps = `#ifndef ${LEAN}\n${C.normal_fragment_maps}\n#endif`;
instead('normal_fragment_begin', '#if defined( USE_NORMALMAP_TANGENTSPACE ) ||', `#if ( defined( USE_NORMALMAP_TANGENTSPACE ) && ! defined( ${LEAN} ) ) ||`);
// sunlight: the same highlight without the two square roots, and one reflection instead of two
instead('lights_physical_pars_fragment', '#define RE_Direct				RE_Direct_Physical', `
float shine(const in float rough, const in float nh, const in float lh) { float a = rough * rough; return D_GGX(a, nh) * .25 / (max(.1, lh * lh) * (rough + .5)); }
void RE_Direct_Short( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = saturate(dot(geometryNormal, directLight.direction)); if (nl <= 0.) return; vec3 irr = nl * directLight.color, h = normalize(directLight.direction + geometryViewDir); float nh = saturate(dot(geometryNormal, h)), lh = saturate(dot(directLight.direction, h));
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect += irr * .04 * shine(material.clearcoatRoughness, nh, lh);
  #endif
  reflectedLight.directSpecular += irr * material.specularColor * shine(material.roughness, nh, lh); reflectedLight.directDiffuse += irr * BRDF_Lambert(material.diffuseColor); }
void RE_IndirectSpecular_Short( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float e = 1. - saturate(dot(geometryNormal, geometryViewDir)), f = e * e * e * e; vec3 s = material.specularColor + (max(vec3(1. - material.roughness), material.specularColor) - material.specularColor) * f;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect += clearcoatRadiance * (.04 + .96 * f);
  #endif
  reflectedLight.indirectSpecular += radiance * s; reflectedLight.indirectDiffuse += material.diffuseColor * (1. - max(s.r, max(s.g, s.b))) * irradiance * RECIPROCAL_PI; }
#ifdef ${LEAN}
#define RE_Direct RE_Direct_Short
#else
#define RE_Direct RE_Direct_Physical
#endif`);
instead('lights_physical_pars_fragment', '#define RE_IndirectSpecular		RE_IndirectSpecular_Physical', `#ifdef ${LEAN}
#define RE_IndirectSpecular RE_IndirectSpecular_Short
#else
#define RE_IndirectSpecular RE_IndirectSpecular_Physical
#endif`);

/** Draws the scene once and brings it to the screen in one step: brightness, film look and colours together. Used instead of the
 *  chain of passes when there is no glow and no shade in corners to add. small: half the memory per pixel. */
export class OneStep {
  constructor(renderer, scene, camera, grade, samples, small) {
    Object.assign(this, { renderer, scene, camera, ratio: 1 }); small &&= renderer.extensions.has('EXT_color_buffer_float');
    this.target = new THREE.WebGLRenderTarget(4, 4, small ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, internalFormat: 'R11F_G11F_B10F', samples } : { type: THREE.HalfFloatType, samples });
    this.uniforms = { tDiffuse: { value: this.target.texture }, toneMappingExposure: { value: 1 }, sat: { value: 1 }, blur: { value: 0 }, tint: { value: grade } };
    this.quad = new FullScreenQuad(new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.uniforms, vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; uniform sampler2D tDiffuse; uniform float sat; uniform vec3 tint; varying vec2 u;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        void main(){ vec2 d=u-vec2(.5,.46); vec3 c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tDiffuse,u).rgb),1.)).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.9*sat); c=mix(c,c*tint,.7); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-dot(d,d)*.45; gl_FragColor=vec4(c,1.); }` })); // the same colours as Grade in main.js
  }
  setPixelRatio(r) { this.ratio = r; }
  setSize(w, h) { this.target.setSize(Math.floor(w * this.ratio), Math.floor(h * this.ratio)); }
  render() { const R = this.renderer; R.setRenderTarget(this.target); R.render(this.scene, this.camera); R.setRenderTarget(null); this.uniforms.toneMappingExposure.value = R.toneMappingExposure; this.quad.render(R); }
  dispose() { this.target.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}
