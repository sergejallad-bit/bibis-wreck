// A broken pixel (not a number, or endless) must never leave its place: the glow would smear a single one over the whole screen, and the picture turns black.
// Phones may treat x >= 0., min() and clamp() as if broken numbers did not exist, so the test looks at the bits.
const BAD = 'bool broken(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }\nbool broken(vec3 v) { return broken(v.x) || broken(v.y) || broken(v.z); }\n';
function patch(m, pairs) { let f = m.fragmentShader; for (const [a, b] of pairs) { if (!f.includes(a)) throw new Error('shader changed: ' + a); f = f.replace(a, b); } m.fragmentShader = f.replace('void main()', BAD + 'void main()'); m.needsUpdate = true; }

/** Shade in corners: rounding pushes a cosine past 1 on walls seen edge-on, as in the underpass, and its angle does not exist. Such a slice counts as open. */
export function solidShade(ao) {
  patch(ao.gtaoMaterial, [['vec2 sinHorizons', 'cosHorizons = clamp(cosHorizons, -1., 1.);\nvec2 sinHorizons'], ['sqrt(1. - cosHorizons * cosHorizons)', 'sqrt(max(vec2(0.), 1. - cosHorizons * cosHorizons))'], ['ao += occlusion;', 'ao += broken(occlusion) ? 1. : occlusion;']]);
  patch(ao.pdMaterial, [['gl_FragColor = FRAGMENT_OUTPUT;', 'if (broken(denoised)) denoised = vec3(1.);\ngl_FragColor = FRAGMENT_OUTPUT;']]);
}
/** The glow leaves broken pixels out. */
export function solidGlow(bloom) { patch(bloom.materialHighPassFilter, [['vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if (broken(texel.rgb)) texel = vec4(0., 0., 0., 1.); texel = clamp(texel, 0., 40.);']]); }
