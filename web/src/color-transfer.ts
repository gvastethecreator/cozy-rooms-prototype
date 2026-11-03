/**
 * The WebGL2 pipeline carries display-referred (sRGB-encoded) values between
 * passes. Effects that model light (blur, bloom, bokeh, glass) decode to linear
 * light on input and encode on output with these exact sRGB transfer curves.
 */
export const COLOR_TRANSFER_GLSL = /* glsl */ `
  vec3 srgbToLinear(vec3 c) {
    c = max(c, vec3(0.0));
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
  }

  float srgbToLinear(float c) {
    c = max(c, 0.0);
    return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4);
  }

  vec3 linearToSrgb(vec3 c) {
    c = max(c, vec3(0.0));
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  // Compresses light above the knee into the remaining range instead of clipping.
  vec3 highlightShoulder(vec3 c, float knee) {
    float k = clamp(knee, 0.0, 0.99);
    vec3 over = max(c - k, vec3(0.0));
    return min(c, vec3(k)) + (1.0 - k) * (1.0 - exp(-over / (1.0 - k)));
  }
`;
