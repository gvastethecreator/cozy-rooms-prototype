// Gaussian scanlines, phosphor mask and highlight halation adapted from Shader Boss's CRTShader.
export const CRT_FRAGMENT = /* glsl */ `
uniform sampler2D tImage;
uniform vec2 uSourceSize;
uniform float uEnabled;
varying vec2 vUv;

vec3 linearColor(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 glowAt(vec2 uv) {
  vec3 c = linearColor(texture2D(tImage, clamp(uv, 0.0, 1.0)).rgb);
  return c * smoothstep(0.22, 0.7, luma(c));
}

void main() {
  vec3 source = texture2D(tImage, vUv).rgb;
  if (uEnabled < 0.5) { gl_FragColor = vec4(source, 1.0); return; }
  vec3 color = linearColor(source);
  float light = luma(color);
  float line = vUv.y * uSourceSize.y;
  float footprint = fwidth(line);
  // Center a beam on an output row, including when each source pixel spans two rows.
  float distanceToLine = abs(fract(line + 0.5 * footprint) - 0.5);
  float sigma = mix(0.16, 0.3, sqrt(clamp(light, 0.0, 1.0)));
  float beam = exp(-0.5 * pow(distanceToLine / sigma, 2.0)) +
               exp(-0.5 * pow((1.0 - distanceToLine) / sigma, 2.0));
  beam *= min(1.0 / (sigma * 2.5066283), 2.4);
  float resolved = 1.0 - smoothstep(0.5, 1.0, footprint);
  color *= mix(1.0, beam, 0.28 * resolved);

  float stripe = mod(floor(gl_FragCoord.x), 3.0);
  vec3 phosphor = stripe < 1.0 ? vec3(1.18, 0.91, 0.91) :
                   stripe < 2.0 ? vec3(0.91, 1.18, 0.91) : vec3(0.91, 0.91, 1.18);
  color *= phosphor;

  vec2 texel = 1.0 / uSourceSize;
  vec3 glow = glowAt(vUv + vec2(texel.x, 0.0)) + glowAt(vUv - vec2(texel.x, 0.0)) +
              glowAt(vUv + vec2(0.0, texel.y)) + glowAt(vUv - vec2(0.0, texel.y));
  color += glow * 0.035;
  vec2 edge = vUv * 2.0 - 1.0;
  color *= 1.0 - 0.1 * smoothstep(0.35, 1.4, dot(edge, edge));
  float peak = max(max(color.r, color.g), color.b);
  if (peak > 0.9) color *= (0.9 + (1.0 - exp(-(peak - 0.9) * 1.6)) * 0.16) / peak;
  gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / 2.2)), 1.0);
}`;
