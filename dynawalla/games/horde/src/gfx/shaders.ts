/* All GLSL for DEEPSWARM. No textures ship with the game: every shape is an
 * SDF evaluated in the fragment shader, and the one texture that exists (the
 * glyph atlas) is drawn into a canvas at boot. */

export const SPRITE_VS = /* glsl */ `#version 300 es
precision highp float;

// per-instance
layout(location=0) in vec2  i_pos;
layout(location=1) in vec2  i_half;
layout(location=2) in float i_rot;
layout(location=3) in vec4  i_col;
layout(location=4) in vec3  i_shape;   // shape id, p0, p1

uniform vec4 u_cam;        // camX, camY, 1/halfW, 1/halfH

out vec2  v_uv;
out vec4  v_col;
out vec3  v_shape;

void main() {
  // Unit quad from the vertex id — no vertex buffer at all.
  vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0,
                     (gl_VertexID & 2) == 0 ? -1.0 : 1.0);
  v_uv = corner;
  v_col = i_col;
  v_shape = i_shape;

  float s = sin(i_rot), c = cos(i_rot);
  vec2 local = corner * i_half;
  vec2 world = i_pos + vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  gl_Position = vec4((world.x - u_cam.x) * u_cam.z, (world.y - u_cam.y) * u_cam.w, 0.0, 1.0);
}`

export const SPRITE_FS = /* glsl */ `#version 300 es
precision highp float;

in vec2  v_uv;
in vec4  v_col;
in vec3  v_shape;
out vec4 o_col;

float hexDist(vec2 p) {
  p = abs(p);
  // flat-top hexagon
  return max(p.x * 0.8660254 + p.y * 0.5, p.y);
}


/* ---- the arcade's creatures: ids 10 and up ----------------------------------
 * Each is laid down back to front with ink(): a dark edge, then the colour. Art
 * faces +x. t moves it: a breath, a tail, an arm. */
float ell(vec2 p, vec2 c, vec2 r) { vec2 q = (p - c) / r; return (length(q) - 1.0) * min(r.x, r.y); }
float cap(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r;
}
float tri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c;
  // Under 0 inside, whichever way round the corners were given.
  float s = -sign(e0.x * e2.y - e0.y * e2.x);
  vec2 v0 = p - a, v1 = p - b, v2 = p - c;
  float d0 = s * (v0.x * e0.y - v0.y * e0.x) / length(e0);
  float d1 = s * (v1.x * e1.y - v1.y * e1.x) / length(e1);
  float d2 = s * (v2.x * e2.y - v2.y * e2.x) / length(e2);
  return max(d0, max(d1, d2));
}
float g_aa;
void lay(inout vec4 o, vec3 c, float d) {
  float m = smoothstep(g_aa, -g_aa, d);
  o = mix(o, vec4(c, 1.0), m);
}
void ink(inout vec4 o, vec3 c, float d) { lay(o, c * 0.22 + vec3(0.0, 0.01, 0.04), d - 0.055); lay(o, c, d); }
void eye(inout vec4 o, vec2 p, vec2 c, float r) {
  lay(o, vec3(0.98, 1.0, 1.0), length(p - c) - r);
  lay(o, vec3(0.03, 0.04, 0.10), length(p - c - vec2(r * 0.22, -r * 0.05)) - r * 0.62);
  lay(o, vec3(1.0), length(p - c - vec2(r * 0.02, r * 0.30)) - r * 0.22);
}
void smile(inout vec4 o, vec2 p, vec2 c, float w) {
  vec2 q = p - c;
  float d = max(abs(length(q - vec2(0.0, w * 0.5)) - w) - 0.028, q.y + w * 0.18);
  lay(o, vec3(0.05, 0.04, 0.10), d);
}

vec4 beast(int id, vec2 p, float t, vec3 c) {
  vec4 o = vec4(0.0);
  vec3 pale = mix(c, vec3(1.0), 0.45);
  vec3 deep = c * 0.62;
  if (id == 10) {                                  // jelly
    for (int i = 0; i < 4; i++) {
      float x = -0.42 + 0.28 * float(i) + sin(p.y * 6.0 + t + float(i)) * 0.07;
      ink(o, deep, max(abs(p.x - x) - 0.055, max(p.y - 0.1, -p.y - 0.62 - 0.14 * sin(t * 0.7 + float(i)))));
    }
    float b = 0.04 * sin(t);
    float bell = max(ell(p, vec2(0.0, 0.12), vec2(0.72 + b, 0.70 - b)), -(p.y + 0.10 + 0.05 * sin(p.x * 17.0)));
    ink(o, c, bell);
    lay(o, pale, ell(p, vec2(-0.22, 0.56), vec2(0.20, 0.09)));
    eye(o, p, vec2(-0.22, 0.24), 0.135); eye(o, p, vec2(0.24, 0.24), 0.135);
    smile(o, p, vec2(0.01, 0.10), 0.12);
  } else if (id == 11) {                           // dart fish
    float w = 0.16 * sin(t * 2.2);
    ink(o, deep, tri(p, vec2(-0.40, 0.0), vec2(-0.90, 0.36 + w), vec2(-0.90, -0.36 + w)));
    ink(o, deep, tri(p, vec2(-0.18, 0.18), vec2(-0.30, 0.56), vec2(0.24, 0.22)));
    ink(o, c, ell(p, vec2(0.10, 0.0), vec2(0.66, 0.32)));
    lay(o, pale, max(ell(p, vec2(0.10, 0.0), vec2(0.62, 0.28)), abs(p.x + 0.12 + p.y * 0.2) - 0.06));
    lay(o, deep, tri(p, vec2(0.02, -0.04), vec2(-0.26, -0.22 + w), vec2(-0.20, 0.06)));
    eye(o, p, vec2(0.44, 0.07), 0.14);
  } else if (id == 12) {                           // puffer
    float a = atan(p.y, p.x);
    float s = abs(fract(a * 2.228) - 0.5) * 2.0;
    float b = 0.03 * sin(t * 0.8);
    float w = 0.10 * sin(t * 1.7);
    ink(o, deep, tri(p, vec2(-0.55, 0.0), vec2(-0.95, 0.26 + w), vec2(-0.95, -0.26 + w)));
    ink(o, deep, length(p) - (0.66 + b + 0.16 * s * s));
    ink(o, c, length(p) - (0.63 + b));
    lay(o, vec3(1.0, 0.97, 0.88), max(length(p) - (0.60 + b), p.y + 0.16));
    eye(o, p, vec2(0.10, 0.18), 0.17); eye(o, p, vec2(0.46, 0.16), 0.14);
    lay(o, vec3(0.25, 0.05, 0.10), length(p - vec2(0.36, -0.12)) - 0.07);
    ink(o, pale, ell(p, vec2(-0.28, -0.10 + w * 0.4), vec2(0.17, 0.10)));
  } else if (id == 13) {                           // squid
    for (int i = 0; i < 4; i++) {
      float x = -0.27 + 0.18 * float(i) + sin(p.y * 7.0 + t * 1.3 + float(i)) * 0.06;
      ink(o, deep, max(abs(p.x - x) - 0.05, max(p.y + 0.1, -p.y - 0.86)));
    }
    ink(o, deep, tri(p, vec2(0.0, 0.98), vec2(-0.52, 0.52), vec2(0.52, 0.52)));
    ink(o, c, ell(p, vec2(0.0, 0.20), vec2(0.38, 0.66)));
    lay(o, pale, ell(p, vec2(-0.12, 0.56), vec2(0.07, 0.17)));
    eye(o, p, vec2(-0.17, 0.0), 0.15); eye(o, p, vec2(0.19, 0.0), 0.15);
    smile(o, p, vec2(0.01, -0.16), 0.09);
  } else if (id == 14) {                           // star
    float a = atan(p.x, p.y) + 0.12 * sin(t * 0.9);
    float k = cos(a * 5.0);
    ink(o, c, (length(p) - (0.56 + 0.26 * k)) * 0.75);
    lay(o, pale, (length(p) - (0.40 + 0.22 * k)) * 0.75);
    lay(o, c, length(p - vec2(0.0, 0.02)) - 0.36);
    eye(o, p, vec2(-0.15, 0.08), 0.13); eye(o, p, vec2(0.17, 0.08), 0.13);
    smile(o, p, vec2(0.01, -0.08), 0.10);
  } else if (id == 15) {                           // swordfish
    float w = 0.13 * sin(t * 1.8);
    ink(o, pale, cap(p, vec2(0.40, 0.02), vec2(0.96, 0.05), 0.02));
    ink(o, deep, tri(p, vec2(-0.48, 0.0), vec2(-0.96, 0.48 + w), vec2(-0.80, 0.0 + w)));
    ink(o, deep, tri(p, vec2(-0.48, 0.0), vec2(-0.96, -0.48 + w), vec2(-0.80, 0.0 + w)));
    ink(o, deep, tri(p, vec2(-0.20, 0.10), vec2(-0.22, 0.62), vec2(0.22, 0.14)));
    ink(o, c, ell(p, vec2(-0.02, 0.0), vec2(0.60, 0.25)));
    lay(o, vec3(1.0, 0.95, 0.86), max(ell(p, vec2(-0.02, 0.0), vec2(0.57, 0.22)), p.y + 0.05));
    eye(o, p, vec2(0.32, 0.07), 0.11);
    lay(o, deep * 0.5, cap(p, vec2(0.22, 0.22), vec2(0.42, 0.17), 0.025));
  } else if (id == 16) {                           // nautilus
    for (int i = 0; i < 4; i++) ink(o, pale, cap(p, vec2(0.36, -0.22 - 0.07 * float(i)), vec2(0.82, -0.12 - 0.17 * float(i) + 0.07 * sin(t * 1.5 + float(i))), 0.045));
    ink(o, vec3(1.0, 0.95, 0.86), length(p - vec2(-0.08, 0.06)) - 0.66);
    float r = length(p - vec2(-0.16, 0.08));
    float a = atan(p.y - 0.08, p.x + 0.16);
    lay(o, c, max(length(p - vec2(-0.08, 0.06)) - 0.63, sin(a * 1.0 + r * 13.0) * 0.12 - 0.02));
    ink(o, pale, ell(p, vec2(0.42, -0.16), vec2(0.26, 0.28)));
    eye(o, p, vec2(0.46, -0.06), 0.15);
  } else if (id == 17) {                           // crab
    float n = 0.07 * sin(t * 1.6);
    for (int i = 0; i < 3; i++) {
      float y = -0.12 - 0.17 * float(i), l = 0.05 * sin(t * 2.4 + float(i) * 2.0);
      vec2 q = vec2(abs(p.x), p.y);
      ink(o, deep, cap(q, vec2(0.40, y), vec2(0.80 - 0.10 * float(i), y - 0.20 + l), 0.05));
    }
    vec2 q = vec2(abs(p.x), p.y);
    ink(o, deep, cap(q, vec2(0.44, 0.04), vec2(0.72, 0.34 + n), 0.07));
    float claw = max(length(q - vec2(0.72, 0.52 + n)) - 0.23, -tri(q, vec2(0.70, 0.52 + n), vec2(0.58, 0.88 + n), vec2(0.84, 0.88 + n)));
    ink(o, c, claw);
    ink(o, deep, cap(q, vec2(0.18, 0.20), vec2(0.20, 0.50), 0.045));
    ink(o, c, ell(p, vec2(0.0, -0.10), vec2(0.56, 0.38)));
    lay(o, pale, ell(p, vec2(-0.2, 0.10), vec2(0.15, 0.06)));
    eye(o, p, vec2(-0.20, 0.54), 0.14); eye(o, p, vec2(0.20, 0.54), 0.14);
    smile(o, p, vec2(0.0, -0.12), 0.15);
  } else if (id == 18) {                           // eel
    float y = 0.20 * sin(p.x * 5.0 - t * 1.6) * smoothstep(0.75, 0.1, p.x);
    float w = 0.17 * smoothstep(-1.0, -0.2, p.x);
    ink(o, deep, max(abs(p.y - y - 0.07) - w - 0.05, abs(p.x + 0.12) - 0.76) * 0.8);
    ink(o, c, max(abs(p.y - y) - w, abs(p.x + 0.12) - 0.82) * 0.8);
    lay(o, pale, max(abs(p.y - y + w * 0.5) - 0.035, abs(p.x + 0.15) - 0.62));
    ink(o, c, ell(p, vec2(0.62, 0.0), vec2(0.30, 0.24)));
    eye(o, p, vec2(0.66, 0.08), 0.12);
    lay(o, vec3(0.05, 0.05, 0.1), cap(p, vec2(0.70, -0.10), vec2(0.88, -0.07), 0.018));
  } else if (id == 19) {                           // ray, from above
    float f = 0.10 * sin(t * 1.3);
    ink(o, deep, cap(p, vec2(-0.40, 0.0), vec2(-0.98, 0.10 * sin(t)), 0.035));
    vec2 q = vec2(p.x, abs(p.y));
    ink(o, c, min(tri(q, vec2(0.62, 0.0), vec2(-0.16 + f, 0.94), vec2(-0.46, 0.0)), tri(vec2(p.x, abs(p.y) - 0.0001), vec2(0.62, 0.0), vec2(-0.46, 0.0), vec2(-0.16 + f, 0.94))));
    ink(o, c, ell(p, vec2(0.12, 0.0), vec2(0.56, 0.27)));
    lay(o, pale, min(length(q - vec2(-0.05, 0.46)) - 0.08, length(q - vec2(-0.18, 0.28)) - 0.055));
    eye(o, p, vec2(0.46, 0.15), 0.12); eye(o, p, vec2(0.46, -0.15), 0.12);
  } else if (id == 20) {                           // urchin
    float a = atan(p.y, p.x) + 0.05 * sin(t * 0.6);
    float s = abs(fract(a * 2.5465) - 0.5) * 2.0;
    ink(o, deep, (length(p) - (0.36 + 0.60 * s * s * s)) * 0.45);
    ink(o, c, length(p) - 0.50);
    lay(o, pale, ell(p, vec2(-0.16, 0.34), vec2(0.14, 0.06)));
    eye(o, p, vec2(-0.17, 0.06), 0.15); eye(o, p, vec2(0.19, 0.06), 0.15);
    lay(o, vec3(0.05, 0.04, 0.1), cap(p, vec2(-0.08, -0.20), vec2(0.10, -0.20), 0.026));
  } else if (id == 21) {                           // octopus
    for (int i = 0; i < 5; i++) {
      float k = float(i) - 2.0;
      vec2 e = vec2(k * 0.36 + 0.06 * sin(t + k), -0.72 + 0.10 * abs(k) + 0.06 * sin(t * 1.4 + k * 1.7));
      ink(o, deep, cap(p, vec2(k * 0.17, -0.10), e, 0.105));
      lay(o, pale, length(p - e) - 0.045);
    }
    ink(o, c, ell(p, vec2(0.0, 0.26), vec2(0.58, 0.62 + 0.02 * sin(t))));
    lay(o, pale, ell(p, vec2(-0.24, 0.62), vec2(0.14, 0.10)));
    eye(o, p, vec2(-0.21, 0.14), 0.165); eye(o, p, vec2(0.23, 0.14), 0.165);
    smile(o, p, vec2(0.01, -0.06), 0.11);
  } else if (id == 22) {                           // angler
    float w = 0.12 * sin(t * 1.3);
    ink(o, deep, tri(p, vec2(-0.50, 0.0), vec2(-0.96, 0.34 + w), vec2(-0.96, -0.34 + w)));
    lay(o, deep * 0.6, cap(p, vec2(0.06, 0.52), vec2(0.42, 0.84), 0.035));
    lay(o, deep * 0.6, cap(p, vec2(0.42, 0.84), vec2(0.72, 0.66), 0.03));
    ink(o, c, ell(p, vec2(-0.02, -0.05), vec2(0.66, 0.58)));
    lay(o, vec3(0.16, 0.03, 0.10), max(ell(p, vec2(0.40, -0.22), vec2(0.36, 0.20)), ell(p, vec2(-0.02, -0.05), vec2(0.62, 0.54))));
    float tooth = abs(fract(p.x * 6.0) - 0.5) * 0.2;
    lay(o, vec3(1.0, 1.0, 0.92), max(ell(p, vec2(0.40, -0.22), vec2(0.33, 0.18)), min(abs(p.y + 0.06) - 0.09 + tooth, abs(p.y + 0.40) - 0.09 + tooth)));
    eye(o, p, vec2(0.24, 0.20), 0.17);
    lay(o, vec3(1.0, 0.95, 0.55), length(p - vec2(0.74, 0.62)) - 0.12);
    lay(o, vec3(1.0), length(p - vec2(0.72, 0.65)) - 0.05);
  } else if (id == 23) {                           // shrimp
    for (int i = 0; i < 4; i++) ink(o, deep, cap(p, vec2(-0.26 + 0.17 * float(i), -0.14), vec2(-0.34 + 0.18 * float(i) + 0.05 * sin(t * 3.0 + float(i)), -0.48), 0.035));
    lay(o, deep, cap(p, vec2(0.56, 0.30), vec2(0.30, 0.86 + 0.05 * sin(t)), 0.028));
    lay(o, deep, cap(p, vec2(0.60, 0.28), vec2(0.60, 0.88 + 0.05 * sin(t + 1.0)), 0.028));
    ink(o, deep, tri(p, vec2(-0.52, -0.30), vec2(-0.92, -0.66), vec2(-0.94, -0.24)));
    ink(o, c, cap(p, vec2(-0.56, -0.26), vec2(-0.34, 0.06), 0.17));
    ink(o, c, cap(p, vec2(-0.34, 0.08), vec2(0.06, 0.20), 0.25));
    ink(o, c, ell(p, vec2(0.34, 0.10), vec2(0.44, 0.31)));
    lay(o, pale, min(cap(p, vec2(-0.16, 0.42), vec2(-0.10, -0.06), 0.03), cap(p, vec2(-0.44, 0.22), vec2(-0.30, -0.12), 0.03)));
    eye(o, p, vec2(0.50, 0.17), 0.14);
  } else if (id == 24) {                           // turtle
    float f = 0.16 * sin(t * 1.1);
    ink(o, pale, cap(p, vec2(0.28, -0.20), vec2(0.06, -0.72 + f), 0.12));
    ink(o, pale, cap(p, vec2(-0.44, -0.20), vec2(-0.72, -0.48 - f * 0.5), 0.09));
    ink(o, pale, cap(p, vec2(0.44, 0.02), vec2(0.70, 0.10), 0.21));
    float shell = max(ell(p, vec2(-0.08, -0.14), vec2(0.64, 0.66)), -p.y - 0.24);
    ink(o, c, shell);
    lay(o, deep, max(shell + 0.05, -min(min(length(p - vec2(-0.08, 0.14)) - 0.18, length(p - vec2(-0.44, 0.02)) - 0.13), length(p - vec2(0.28, 0.02)) - 0.13)) + 0.0);
    lay(o, c * 1.15, min(min(length(p - vec2(-0.08, 0.14)) - 0.17, length(p - vec2(-0.44, 0.02)) - 0.12), length(p - vec2(0.28, 0.02)) - 0.12));
    eye(o, p, vec2(0.76, 0.17), 0.12);
    smile(o, p, vec2(0.80, 0.03), 0.07);
  } else if (id == 25) {                           // seahorse
    float w = 0.05 * sin(t);
    ink(o, c, abs(length(p - vec2(-0.02 + w, -0.60)) - 0.17) - 0.07);
    ink(o, deep, tri(p, vec2(-0.20, 0.14), vec2(-0.56, 0.22 + w), vec2(-0.34, -0.22)));
    ink(o, c, cap(p, vec2(-0.02, 0.18), vec2(-0.16 + w * 0.5, -0.46), 0.17));
    ink(o, c, ell(p, vec2(0.04, 0.00), vec2(0.27, 0.34)));
    lay(o, vec3(1.0, 0.95, 0.86), ell(p, vec2(0.12, -0.02), vec2(0.13, 0.26)));
    ink(o, c, cap(p, vec2(0.20, 0.46), vec2(0.70, 0.36), 0.075));
    ink(o, deep, tri(p, vec2(-0.18, 0.60), vec2(-0.22, 0.98), vec2(0.18, 0.72)));
    ink(o, c, length(p - vec2(0.06, 0.50)) - 0.29);
    eye(o, p, vec2(0.14, 0.54), 0.14);
  } else if (id == 26) {                           // narwhal
    float w = 0.12 * sin(t * 1.1);
    ink(o, vec3(1.0, 0.92, 0.66), tri(p, vec2(0.40, 0.18), vec2(0.98, 0.62), vec2(0.50, 0.04)));
    ink(o, deep, tri(p, vec2(-0.52, 0.0), vec2(-0.96, 0.40 + w), vec2(-0.70, -0.06 + w)));
    ink(o, deep, tri(p, vec2(-0.52, 0.0), vec2(-0.98, -0.18 + w), vec2(-0.62, -0.10)));
    ink(o, c, ell(p, vec2(0.02, -0.06), vec2(0.66, 0.46)));
    lay(o, vec3(0.98, 1.0, 1.0), max(ell(p, vec2(0.02, -0.06), vec2(0.62, 0.42)), p.y + 0.18));
    ink(o, deep, tri(p, vec2(-0.02, -0.20), vec2(-0.32, -0.62 + w), vec2(0.18, -0.26)));
    eye(o, p, vec2(0.36, 0.06), 0.13);
    smile(o, p, vec2(0.46, -0.10), 0.09);
  } else if (id == 27) {                           // lantern fish
    float w = 0.15 * sin(t * 1.6);
    ink(o, deep, tri(p, vec2(-0.42, 0.0), vec2(-0.92, 0.38 + w), vec2(-0.84, -0.36 + w)));
    lay(o, deep * 0.7, cap(p, vec2(0.04, 0.40), vec2(0.20, 0.76), 0.035));
    ink(o, vec3(1.0, 0.97, 0.70), length(p - vec2(0.26, 0.80)) - 0.13);
    ink(o, deep, tri(p, vec2(-0.30, 0.26), vec2(-0.36, 0.66), vec2(0.06, 0.38)));
    ink(o, c, ell(p, vec2(0.06, -0.04), vec2(0.60, 0.50)));
    lay(o, vec3(1.0, 0.98, 0.86), max(ell(p, vec2(0.06, -0.04), vec2(0.56, 0.46)), p.y + 0.18));
    ink(o, deep, tri(p, vec2(0.04, -0.10), vec2(-0.30, -0.30 + w), vec2(-0.22, 0.04)));
    eye(o, p, vec2(0.36, 0.08), 0.17);
    smile(o, p, vec2(0.46, -0.16), 0.10);
  } else if (id == 28) {                           // crown
    float d = max(max(abs(p.x) - 0.86, -p.y - 0.8), p.y - 0.05 - 0.8 * abs(fract(p.x * 1.16 + 0.5) - 0.5) * 2.0 + 0.1);
    ink(o, c, d * 0.6);
    lay(o, vec3(1.0, 0.98, 0.85), length(p - vec2(0.0, -0.42)) - 0.16);
  } else if (id == 30) {                           // giant isopod, open and dizzy
    for (int i = 0; i < 5; i++) {
      float x = -0.52 + 0.24 * float(i);
      ink(o, deep, cap(p, vec2(x, -0.20), vec2(x + 0.06 + 0.05 * sin(t * 2.0 + float(i)), -0.66), 0.045));
    }
    ink(o, deep, tri(p, vec2(-0.62, 0.02), vec2(-0.98, 0.22), vec2(-0.98, -0.24)));
    float back = max(ell(p, vec2(-0.10, -0.14), vec2(0.70, 0.62)), -p.y - 0.26);
    ink(o, c, back);
    lay(o, deep, max(back + 0.04, abs(fract((p.x + 0.12 * p.y) * 3.6) - 0.5) - 0.07));
    ink(o, pale, ell(p, vec2(0.52, -0.02), vec2(0.36, 0.34)));
    lay(o, deep, cap(p, vec2(0.66, 0.28), vec2(0.86, 0.72 + 0.05 * sin(t * 1.3)), 0.03));
    lay(o, deep, cap(p, vec2(0.50, 0.30), vec2(0.56, 0.78 + 0.05 * sin(t * 1.3 + 1.0)), 0.03));
    // Eyes going round.
    for (int i = 0; i < 2; i++) {
      vec2 q = p - vec2(0.38 + 0.28 * float(i), 0.06);
      lay(o, vec3(1.0), length(q) - 0.145);
      lay(o, vec3(0.05, 0.04, 0.12), max(length(q) - 0.125, abs(sin(atan(q.y, q.x) * 0.5 + length(q) * 26.0 - t * 1.5)) * 0.1 - 0.04));
    }
    lay(o, vec3(0.05, 0.04, 0.1), abs(ell(p, vec2(0.54, -0.18), vec2(0.07, 0.06))) - 0.018);
  } else if (id == 31) {                           // the same, rolled up tight and turning
    float s = sin(-t * 1.6), k = cos(-t * 1.6);
    vec2 q = mat2(k, -s, s, k) * p;
    float r = length(q);
    ink(o, deep, r - 0.80 - 0.05 * cos(atan(q.y, q.x) * 9.0));
    ink(o, c, r - 0.76);
    lay(o, deep, max(r - 0.73, abs(fract((q.x + 0.35 * q.y * q.y) * 3.2) - 0.5) - 0.08));
    lay(o, pale, max(r - 0.70, abs(fract((q.x + 0.35 * q.y * q.y) * 3.2 + 0.24) - 0.5) - 0.035));
    lay(o, pale, ell(p, vec2(-0.28, 0.44), vec2(0.17, 0.09)));
  } else if (id == 32) {                           // sea butterfly
    float f = 0.62 + 0.38 * sin(t * 2.6);
    vec2 q = vec2(abs(p.x) / f, p.y);
    ink(o, c, ell(q, vec2(0.48, 0.26), vec2(0.44, 0.40)));
    ink(o, deep, ell(q, vec2(0.38, -0.30), vec2(0.30, 0.30)));
    lay(o, pale, ell(q, vec2(0.54, 0.30), vec2(0.20, 0.17)));
    lay(o, pale, length(q - vec2(0.42, -0.32)) - 0.09);
    ink(o, vec3(0.98, 0.95, 1.0), ell(p, vec2(0.0, -0.06), vec2(0.17, 0.50)));
    lay(o, deep, cap(vec2(abs(p.x), p.y), vec2(0.05, 0.42), vec2(0.20, 0.74), 0.026));
    ink(o, vec3(0.98, 0.95, 1.0), length(p - vec2(0.0, 0.34)) - 0.23);
    eye(o, p, vec2(-0.09, 0.36), 0.095); eye(o, p, vec2(0.11, 0.36), 0.095);
    smile(o, p, vec2(0.01, 0.24), 0.06);
  } else if (id == 33) {                           // sea bunny
    float w = 0.05 * sin(t * 1.4);
    ink(o, vec3(0.30, 0.24, 0.30), cap(p, vec2(0.34, 0.30), vec2(0.28 - w, 0.88), 0.085));
    ink(o, vec3(0.30, 0.24, 0.30), cap(p, vec2(0.52, 0.28), vec2(0.62 + w, 0.84), 0.085));
    ink(o, pale, tri(p, vec2(-0.50, 0.06), vec2(-0.86, 0.44 + w), vec2(-0.40, 0.40)));
    float body = max(ell(p, vec2(-0.04, -0.20), vec2(0.78, 0.60)), -p.y - 0.46);
    ink(o, c, body);
    vec2 k = fract(p * 4.2 + vec2(0.5 * step(0.5, fract(p.y * 2.1)), 0.0)) - 0.5;
    lay(o, vec3(0.34, 0.27, 0.32), max(length(k) - 0.13, max(body + 0.08, p.x - 0.18)));
    eye(o, p, vec2(0.36, 0.00), 0.135); eye(o, p, vec2(0.62, -0.02), 0.115);
    lay(o, vec3(1.0, 0.60, 0.66), length(p - vec2(0.51, -0.15)) - 0.05);
  } else if (id == 34) {                           // mooncalf
    float w = 0.10 * sin(t * 0.8);
    ink(o, deep, ell(p, vec2(-0.80, 0.06 + w), vec2(0.17, 0.34)));
    ink(o, deep, cap(p, vec2(0.18, -0.24), vec2(-0.04, -0.70 + w), 0.12));
    ink(o, c, ell(p, vec2(-0.06, 0.0), vec2(0.72, 0.50)));
    lay(o, pale, max(ell(p, vec2(-0.06, 0.0), vec2(0.68, 0.46)), p.y + 0.20));
    // A moon on its side.
    lay(o, vec3(1.0, 0.98, 0.86), max(length(p - vec2(-0.26, 0.12)) - 0.19, -(length(p - vec2(-0.16, 0.17)) - 0.16)));
    ink(o, pale, ell(p, vec2(0.62, -0.08), vec2(0.27, 0.23)));
    lay(o, vec3(0.10, 0.08, 0.16), length(vec2(abs(p.x - 0.70) - 0.07, p.y + 0.02)) - 0.03);
    eye(o, p, vec2(0.40, 0.16), 0.115);
    smile(o, p, vec2(0.66, -0.17), 0.09);
  } else if (id == 35) {                           // penguin, swimming on its front
    float w = 0.16 * sin(t * 2.0);
    ink(o, vec3(1.0, 0.66, 0.20), tri(p, vec2(-0.56, -0.10), vec2(-0.94, -0.02 + w * 0.5), vec2(-0.86, -0.34 + w * 0.5)));
    ink(o, c, ell(p, vec2(-0.08, -0.02), vec2(0.66, 0.42)));
    lay(o, vec3(1.0, 1.0, 0.97), ell(p, vec2(0.00, -0.18), vec2(0.54, 0.25)));
    ink(o, vec3(1.0, 0.70, 0.22), tri(p, vec2(0.66, 0.26), vec2(0.99, 0.12), vec2(0.66, 0.02)));
    ink(o, c, length(p - vec2(0.44, 0.16)) - 0.34);
    lay(o, vec3(1.0, 1.0, 0.97), ell(p, vec2(0.52, 0.11), vec2(0.23, 0.23)));
    ink(o, deep, tri(p, vec2(0.10, 0.04), vec2(-0.44, 0.52 + w), vec2(-0.26, -0.02)));
    eye(o, p, vec2(0.52, 0.18), 0.12);
  } else if (id == 36) {                           // seal
    float w = 0.12 * sin(t * 1.2);
    ink(o, deep, tri(p, vec2(-0.56, -0.02), vec2(-0.98, 0.28 + w), vec2(-0.86, -0.02 + w)));
    ink(o, deep, tri(p, vec2(-0.56, -0.06), vec2(-0.98, -0.26 + w), vec2(-0.84, 0.02 + w)));
    ink(o, c, ell(p, vec2(-0.12, -0.06), vec2(0.62, 0.38)));
    lay(o, pale, max(ell(p, vec2(-0.12, -0.06), vec2(0.58, 0.34)), p.y + 0.18));
    ink(o, deep, tri(p, vec2(0.12, -0.16), vec2(-0.24, -0.64 + w), vec2(-0.12, -0.18)));
    ink(o, c, length(p - vec2(0.44, 0.14)) - 0.36);
    ink(o, pale, ell(p, vec2(0.64, 0.02), vec2(0.19, 0.14)));
    lay(o, vec3(0.08, 0.06, 0.10), ell(p, vec2(0.73, 0.09), vec2(0.07, 0.05)));
    lay(o, deep, cap(p, vec2(0.62, 0.00), vec2(0.40, -0.05), 0.012));
    lay(o, deep, cap(p, vec2(0.62, -0.05), vec2(0.42, -0.14), 0.012));
    eye(o, p, vec2(0.42, 0.22), 0.13);
  } else if (id == 37) {                           // ink: a fat round drop with a dark heart, trailing two more
    lay(o, vec3(1.0, 0.93, 0.95), length(p - vec2(-0.82, 0.03 * sin(t * 3.0))) - 0.13);
    lay(o, vec3(1.0, 0.93, 0.95), length(p - vec2(-0.48, 0.05 * sin(t * 3.0 + 1.0))) - 0.22);
    lay(o, vec3(1.0, 0.93, 0.95), length(p - vec2(0.24, 0.0)) - 0.60);
    lay(o, c, length(p - vec2(0.24, 0.0)) - 0.49);
    lay(o, vec3(0.10, 0.02, 0.12), length(p - vec2(0.26, -0.02)) - 0.32);
    lay(o, c, length(p - vec2(-0.48, 0.05 * sin(t * 3.0 + 1.0))) - 0.13);
  } else if (id == 38) {                           // bow
    ink(o, c, tri(p, vec2(0.0, 0.0), vec2(-0.86, 0.50), vec2(-0.86, -0.50)));
    ink(o, c, tri(p, vec2(0.0, 0.0), vec2(0.86, 0.50), vec2(0.86, -0.50)));
    lay(o, pale, min(length(p - vec2(-0.60, 0.04)), length(p - vec2(0.60, 0.04))) - 0.11);
    ink(o, deep, length(p) - 0.22);
  } else if (id == 39) {                           // party hat
    ink(o, c, tri(p, vec2(0.0, 0.70), vec2(-0.58, -0.62), vec2(0.58, -0.62)));
    lay(o, pale, max(tri(p, vec2(0.0, 0.70), vec2(-0.58, -0.62), vec2(0.58, -0.62)), abs(fract(p.y * 1.9 + p.x * 0.7) - 0.5) - 0.15));
    ink(o, vec3(1.0, 0.95, 0.7), length(p - vec2(0.0, 0.72)) - 0.20);
  } else if (id == 40) {                           // top hat
    ink(o, c, max(abs(p.x) - 0.46, abs(p.y - 0.12) - 0.62));
    lay(o, vec3(1.0, 0.36, 0.42), max(abs(p.x) - 0.44, abs(p.y + 0.30) - 0.12));
    ink(o, c, ell(p, vec2(0.0, -0.56), vec2(0.86, 0.15)));
  } else if (id == 41) {                           // flower
    for (int k = 0; k < 6; k++) {
      float a = float(k) * 1.0472 + 0.15 * sin(t * 0.8);
      ink(o, c, length(p - 0.50 * vec2(cos(a), sin(a))) - 0.30);
    }
    ink(o, vec3(1.0, 0.84, 0.30), length(p) - 0.30);
  } else if (id == 42) {                           // propeller cap
    ink(o, c, max(ell(p, vec2(0.0, -0.50), vec2(0.70, 0.72)), -p.y - 0.50));
    lay(o, pale, max(ell(p, vec2(0.0, -0.50), vec2(0.24, 0.70)), -p.y - 0.48));
    ink(o, deep, cap(p, vec2(0.0, 0.22), vec2(0.0, 0.46), 0.05));
    ink(o, vec3(1.0, 0.40, 0.36), ell(p, vec2(0.0, 0.52), vec2(0.20 + 0.52 * abs(cos(t * 1.6)), 0.12)));
  } else if (id == 43) {                           // pirate hat
    ink(o, c, max(ell(p, vec2(0.0, -0.44), vec2(0.94, 1.02)), -p.y - 0.42 + 0.22 * p.x * p.x));
    lay(o, vec3(1.0, 0.84, 0.36), abs(max(ell(p, vec2(0.0, -0.44), vec2(0.82, 0.88)), -p.y - 0.30 + 0.22 * p.x * p.x)) - 0.035);
    lay(o, vec3(1.0, 0.98, 0.92), length(p - vec2(0.0, 0.12)) - 0.20);
    lay(o, c, min(length(p - vec2(-0.08, 0.13)), length(p - vec2(0.08, 0.13))) - 0.05);
  } else if (id == 44) {                           // wizard hat
    ink(o, c, tri(p, vec2(0.34 + 0.05 * sin(t), 0.90), vec2(-0.48, -0.52), vec2(0.48, -0.52)));
    lay(o, vec3(1.0, 0.90, 0.45), min(length(p - vec2(0.05, 0.10)) - 0.10, min(length(p - vec2(-0.16, -0.28)) - 0.07, length(p - vec2(0.24, -0.24)) - 0.06)));
    ink(o, c, ell(p, vec2(0.0, -0.60), vec2(0.90, 0.17)));
  } else if (id == 45) {                           // a ring of light
    float hl = abs(ell(p, vec2(0.0, 0.06 * sin(t)), vec2(0.78, 0.30))) - 0.09;
    lay(o, vec3(1.0, 0.96, 0.70), hl);
    lay(o, vec3(1.0, 1.0, 0.95), hl + 0.06);
  } else {                                         // chest
    ink(o, c, max(abs(p.x) - 0.78, abs(p.y + 0.24) - 0.40));
    ink(o, c * 1.2, max(ell(p, vec2(0.0, 0.14), vec2(0.82, 0.56)), -p.y + 0.12));
    lay(o, vec3(1.0, 0.82, 0.30), min(abs(p.y - 0.14) - 0.05, abs(abs(p.x) - 0.46) - 0.06) + 4.0 * max(0.0, max(abs(p.x) - 0.78, abs(p.y) - 0.62)));
    ink(o, vec3(1.0, 0.88, 0.42), length(p - vec2(0.0, 0.10)) - 0.15);
  }
  return o;
}

void main() {
  int   id = int(v_shape.x + 0.5);
  float p0 = v_shape.y;
  float p1 = v_shape.z;
  vec2  uv = v_uv;
  g_aa = 0.75 * fwidth(uv.x) + 0.75 * fwidth(uv.y);
  if (id >= 10) {
    vec4 b = beast(id, uv, p0, v_col.rgb);
    float k = b.a * v_col.a;
    if (k <= 0.004) discard;
    // A little over full: the film curve at the end takes it back down.
    o_col = vec4(mix(b.rgb * 1.3, vec3(1.2), clamp(p1, 0.0, 0.85)) * k, k);
    return;
  }
  float a  = 0.0;

  if (id == 0) {                                   // DISC — soft radial glow
    float r = length(uv);
    a = pow(max(0.0, 1.0 - r), max(0.35, p0));
  } else if (id == 1) {                            // RING
    float r = length(uv);
    float w = max(0.02, p0);
    a = smoothstep(w, 0.0, abs(r - (1.0 - w))) ;
    a *= smoothstep(1.02, 0.98, r);
  } else if (id == 2) {                            // SHARD — elongated diamond
    float d = abs(uv.x) + abs(uv.y);
    a = smoothstep(1.0, 1.0 - max(0.08, p0), d);
    a += 0.65 * smoothstep(0.55, 0.0, d);          // hot core
  } else if (id == 3) {                            // DART — triangle, +y nose
    float d = max(abs(uv.x) * 1.15 + (uv.y * 0.5 + 0.5) * 0.6 - 0.55, -uv.y - 0.95);
    a = smoothstep(0.06, -0.14, d);
    a += 0.5 * smoothstep(0.0, -0.5, d);
  } else if (id == 4) {                            // CHITIN — hex body + rim
    float h = hexDist(uv);
    float body = smoothstep(0.98, 0.90, h);
    float rim  = smoothstep(0.10, 0.0, abs(h - 0.90));
    float core = pow(max(0.0, 1.0 - length(uv) * 1.55), 2.2);
    a = body * 0.30 + rim * 1.0 + core * (0.55 + p0);
  } else if (id == 5) {                            // SPARK — 4-point flare
    float r = length(uv);
    float cross_ = pow(max(0.0, 1.0 - abs(uv.x) * (7.0 + p0 * 26.0)), 2.0)
                 + pow(max(0.0, 1.0 - abs(uv.y) * (7.0 + p0 * 26.0)), 2.0);
    a = pow(max(0.0, 1.0 - r), 3.0) * 1.35 + cross_ * max(0.0, 1.0 - r) * 0.9;
  } else if (id == 6) {                            // CAPSULE — tracer
    float d = length(vec2(max(abs(uv.x) - (1.0 - p0), 0.0), uv.y * (1.0 / max(0.05, p0))));
    a = smoothstep(1.0, 0.25, d);
    a += 0.8 * smoothstep(0.5, 0.0, d);
  } else if (id == 7) {                            // GEM — rhombus + rim
    float d = abs(uv.x) * 1.0 + abs(uv.y) * 0.78;
    a = smoothstep(0.14, 0.0, abs(d - 0.82)) * 1.2 + smoothstep(0.82, 0.1, d) * 0.55;
  } else {                                         // fallback: square-ish glow
    a = max(0.0, 1.0 - max(abs(uv.x), abs(uv.y)));
  }

  a *= v_col.a;
  if (a <= 0.002) discard;
  // Additive, premultiplied. p1 lifts the whole thing toward white so a
  // "hot" instance blooms without changing hue.
  vec3 rgb = mix(v_col.rgb, vec3(1.0), clamp(p1, 0.0, 1.0));
  // Alpha 0: light only adds, under either blend the renderer sets.
  o_col = vec4(rgb * a, 0.0);
}`

export const GLYPH_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec2 i_pos;
layout(location=1) in vec2 i_half;
layout(location=2) in vec4 i_uv;     // u0,v0,u1,v1
layout(location=3) in vec4 i_col;
uniform vec4 u_cam;
out vec2 v_uv;
out vec4 v_col;
void main() {
  vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0,
                     (gl_VertexID & 2) == 0 ? -1.0 : 1.0);
  v_uv = vec2(mix(i_uv.x, i_uv.z, corner.x * 0.5 + 0.5),
              mix(i_uv.w, i_uv.y, corner.y * 0.5 + 0.5));
  v_col = i_col;
  vec2 world = i_pos + corner * i_half;
  gl_Position = vec4((world.x - u_cam.x) * u_cam.z, (world.y - u_cam.y) * u_cam.w, 0.0, 1.0);
}`

export const GLYPH_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_col;
uniform sampler2D u_tex;
out vec4 o_col;
void main() {
  float m = texture(u_tex, v_uv).a;
  if (m <= 0.004) discard;
  float a = m * v_col.a;
  o_col = vec4(v_col.rgb * a, a);
}`

/** Fullscreen triangle — no attributes. */
export const FS_TRI_VS = /* glsl */ `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

export const ABYSS_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o_col;
uniform vec2  u_res;
uniform vec2  u_cam;
uniform float u_time;
uniform float u_intensity;   // 0..1 how deep the run has gone
uniform float u_scale;       // world units per pixel
uniform float u_light;       // 0 the abyss; 1 the sunlit shallows (a light scheme)
uniform float u_water;       // the arcade's water, 0 to 6; under 0, the lattice
uniform float u_plain;       // 1: the floor in one wash
uniform vec3  u_deep;
uniform vec3  u_glow;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

/* The arcade's sea floor. One thing grows in each patch of it: which, and how
 * big, comes from the patch; what kind of thing comes from the water. */
vec3 floorOf(vec2 world, vec2 uv) {
  vec3 col = mix(u_deep * 0.62, u_deep * 1.35, smoothstep(0.0, 1.0, uv.y));
  col = mix(col, col * vec3(0.9, 0.72, 0.95), u_intensity * 0.5);
  float big = noise(world * 0.0042);
  float ripple = noise(vec2(world.x * 0.010 + big * 3.0, world.y * 0.034));
  col *= 0.80 + 0.40 * big;
  col += u_glow * 0.085 * smoothstep(0.52, 0.72, ripple);

  vec2 at = world * 0.0082;
  vec2 cell = floor(at);
  vec2 q = fract(at) - 0.5;
  float h = hash(cell);
  float h2 = hash(cell + 17.3);
  if (h > 0.42) {
    float size = 0.17 + 0.24 * h2;
    q += (vec2(h2, fract(h * 7.0)) - 0.5) * (0.92 - 2.0 * size);
    float r = length(q);
    float a = atan(q.y, q.x) + h * 6.28;
    float d;
    float inner = 0.0;
    if (u_water < 0.5) {                           // coral: petals
      d = r - size * (0.72 + 0.28 * cos(a * floor(4.0 + h2 * 4.0)));
      inner = smoothstep(0.03, 0.0, abs(r - size * 0.42) - 0.012);
    } else if (u_water < 1.5) {                    // kelp: long leaves, leaning together
      float lean = sin(u_time * 0.7 + cell.x) * 0.10;
      vec2 k = vec2(q.x + lean * (q.y + 0.4), q.y);
      d = abs(k.x) - 0.05 - 0.05 * sin(k.y * 14.0 + h * 9.0) - (0.45 - abs(k.y)) * 0.05;
      d = max(d, abs(k.y) - 0.44);
      inner = smoothstep(0.018, 0.0, abs(k.x));
    } else if (u_water < 2.5) {                    // the ship: planks and rings
      vec2 k = mat2(cos(h * 6.0), -sin(h * 6.0), sin(h * 6.0), cos(h * 6.0)) * q;
      d = h2 > 0.62 ? abs(r - size * 0.8) - 0.035 : max(abs(k.x) - size * 1.15, abs(k.y) - 0.065);
      inner = h2 > 0.62 ? 0.0 : smoothstep(0.012, 0.0, abs(k.y));
    } else if (u_water < 3.5) {                    // vents: stones with fire in the cracks
      d = r - size * (0.86 + 0.14 * sin(a * 5.0) * sin(a * 3.0 + 1.0));
      inner = smoothstep(0.03, 0.0, abs(sin(a * 2.0) * r)) * (0.8 + 0.6 * sin(u_time * 1.3 + h * 9.0));
    } else if (u_water < 4.5) {                    // ice: splinters of light
      float k = cos(floor(0.5 + a / 1.0472) * 1.0472 - a) * r;
      d = k - size * 0.85;
      inner = smoothstep(0.014, 0.0, abs(k - size * 0.45));
    } else if (u_water > 5.5) {                    // the pool: round leaves, and rings on the water
      d = max(r - size * 0.95, 0.10 - abs(atan(sin(a), cos(a))) * r * 0.9 - 0.08);
      inner = smoothstep(0.02, 0.0, abs(fract(r / size * 1.5 - u_time * 0.16) - 0.5) * 0.12);
    } else {                                       // the deep: small lamps, far apart
      d = r - size * 0.30;
      inner = pow(max(0.0, 1.0 - r / (size * 1.2)), 2.0) * (0.7 + 0.5 * sin(u_time * 0.9 + h * 20.0));
    }
    float body = smoothstep(0.012, -0.012, d);
    col = mix(col, u_deep * (0.42 + 0.35 * h2) + u_glow * 0.10, body * 0.72);
    col += u_glow * (0.13 * smoothstep(0.03, 0.0, abs(d)) + 0.30 * inner * max(body, u_water > 4.5 && u_water < 5.5 ? 1.0 : 0.0));
  }
  if (u_water > 5.5) {
    // The moon, lying on the pool a long way down, and its broken light.
    vec2 m = uv - vec2(0.72, 0.74) - u_cam * 0.00004;
    m.x *= u_res.x / u_res.y;
    float md = length(m) + 0.003 * sin(m.y * 90.0 + u_time * 1.4);
    col += vec3(0.95, 0.92, 0.80) * (0.34 * smoothstep(0.135, 0.125, md) + 0.16 * smoothstep(0.42, 0.0, md));
  }
  // Light coming down through the water.
  float ray = noise(vec2(world.x * 0.006 + world.y * 0.0022 + u_time * 0.05, u_time * 0.07));
  col += u_glow * 0.26 * pow(ray, 3.0) * smoothstep(-0.1, 1.0, uv.y);
  // Snow, drifting.
  vec2 sp = world * 0.02 + vec2(sin(u_time * 0.2) * 0.5, u_time * 0.35);
  if (hash(floor(sp)) > 0.982) col += (u_glow + 0.25) * pow(max(0.0, 1.0 - length(fract(sp) - 0.5) * 3.4), 5.0) * 0.6;
  return col * (1.0 + u_light * 0.8);
}

void main() {
  vec2 frag = v_uv * u_res;
  vec2 world = (frag - u_res * 0.5) * u_scale + u_cam;
  if (u_water > -0.5 && u_plain > 0.5) {
    // The same water and the same growth on it, as soft rounds: no noise at all.
    vec2 at = world * 0.0082;
    vec2 q = fract(at) - 0.5;
    float h = hash(floor(at));
    float r = dot(q, q);
    vec3 c = mix(u_deep * 0.55, u_deep * 1.3, v_uv.y);
    float body = h > 0.42 ? smoothstep(0.02 + 0.10 * h, 0.0, r) : 0.0;
    o_col = vec4((c + u_glow * 0.10 * body) * (1.0 + u_light * 0.8), 1.0);
    return;
  }
  if (u_water > -0.5) {
    o_col = vec4(floorOf(world, v_uv), 1.0);
    return;
  }

  // Deep water: indigo that warms very slightly as the run escalates.
  vec3 col = mix(vec3(0.016, 0.021, 0.055), vec3(0.045, 0.017, 0.062), u_intensity);
  // Shallows: open teal water with the light coming down through it. Still
  // dark enough under the HUD for the swarm's glow to read against.
  col = mix(col, mix(vec3(0.036, 0.092, 0.125), vec3(0.042, 0.08, 0.118), u_intensity), u_light);

  // Slow caustic sheets, two octaves, drifting in opposite directions.
  float c1 = noise(world * 0.0032 + vec2(u_time * 0.019, -u_time * 0.011));
  float c2 = noise(world * 0.0071 - vec2(u_time * 0.013, u_time * 0.023));
  float caustic = pow(max(0.0, c1 * 0.65 + c2 * 0.5 - 0.44), 2.4);
  col += vec3(0.10, 0.26, 0.42) * caustic * (0.5 + u_intensity * 0.9 + u_light * 0.6);

  // The lattice. Two scales, the finer one fading out as you zoom.
  vec2 g = world * 0.0125;
  vec2 gf = abs(fract(g) - 0.5);
  float line = smoothstep(0.5, 0.47, max(gf.x, gf.y));
  col += vec3(0.05, 0.11, 0.20) * line * 0.55;

  vec2 g2 = world * 0.0025;
  vec2 gf2 = abs(fract(g2) - 0.5);
  float line2 = smoothstep(0.5, 0.485, max(gf2.x, gf2.y));
  col += vec3(0.08, 0.16, 0.30) * line2 * 0.7;

  // Marine snow: slow motes drifting through the beam.
  vec2 sp = world * 0.02 + vec2(0.0, u_time * 0.35);
  vec2 si = floor(sp);
  float m = hash(si);
  if (m > 0.986) {
    vec2 sf = fract(sp) - 0.5;
    float d = length(sf);
    col += vec3(0.35, 0.62, 0.85) * pow(max(0.0, 1.0 - d * 3.4), 5.0) * 0.55;
  }

  o_col = vec4(col, 1.0);
}`

export const BRIGHT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o_col;
uniform sampler2D u_tex;
uniform float u_threshold;
void main() {
  vec3 c = texture(u_tex, v_uv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(0.0, l - u_threshold) / max(0.0001, l);
  o_col = vec4(c * k, 1.0);
}`

export const BLUR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o_col;
uniform sampler2D u_tex;
uniform vec2 u_dir;      // texel step
void main() {
  // 9-tap gaussian folded into 5 bilinear fetches.
  vec3 c = texture(u_tex, v_uv).rgb * 0.2270270270;
  c += texture(u_tex, v_uv + u_dir * 1.3846153846).rgb * 0.3162162162;
  c += texture(u_tex, v_uv - u_dir * 1.3846153846).rgb * 0.3162162162;
  c += texture(u_tex, v_uv + u_dir * 3.2307692308).rgb * 0.0702702703;
  c += texture(u_tex, v_uv - u_dir * 3.2307692308).rgb * 0.0702702703;
  o_col = vec4(c, 1.0);
}`

export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o_col;
uniform sampler2D u_scene;
uniform sampler2D u_bloom0;
uniform sampler2D u_bloom1;
uniform float u_bloomAmt0;
uniform float u_bloomAmt1;
uniform float u_aberration;
uniform float u_vignette;
uniform vec4  u_flash;      // rgb + strength
uniform float u_time;
uniform float u_desat;      // 1 while the Rift is open
uniform vec2  u_dark;       // the arcade's dark water: how dark, and the view's shape

vec3 tonemap(vec3 x) {
  // Filmic-ish. Keeps hue as things blow out instead of going magenta.
  x = max(vec3(0.0), x);
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}

void main() {
  vec2 uv = v_uv;
  vec2 off = (uv - 0.5) * u_aberration;

  vec3 scene;
  if (u_aberration > 0.0001) {
    scene.r = texture(u_scene, uv + off).r;
    scene.g = texture(u_scene, uv).g;
    scene.b = texture(u_scene, uv - off).b;
  } else {
    scene = texture(u_scene, uv).rgb;
  }

  vec3 bloom = texture(u_bloom0, uv).rgb * u_bloomAmt0
             + texture(u_bloom1, uv).rgb * u_bloomAmt1;

  vec3 col = scene + bloom;
  col = tonemap(col * 1.06);

  // Flash is additive and clamped; the caller rate-limits it.
  col += u_flash.rgb * u_flash.a;

  float r = length((uv - 0.5) * vec2(1.0, 0.92));
  col *= mix(1.0, smoothstep(0.95, 0.28, r), u_vignette);

  if (u_dark.x > 0.001) {
    // In units of the square root of the view's area, so a phone and a laptop see as far.
    float far = length((uv - 0.5) * 2.0 * vec2(sqrt(u_dark.y), 1.0 / sqrt(u_dark.y)));
    col *= mix(1.0, 0.16 + 0.84 * smoothstep(1.02, 0.42, far), u_dark.x);
  }

  if (u_desat > 0.001) {
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(l) * vec3(0.72, 0.78, 1.05), u_desat);
  }

  // A whisper of grain so flat areas do not band on cheap panels.
  float g = fract(sin(dot(uv * u_time, vec2(12.9898, 78.233))) * 43758.5453);
  col += (g - 0.5) * 0.012;

  o_col = vec4(col, 1.0);
}`

export const STAIN_FADE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o_col;
uniform sampler2D u_tex;
uniform float u_fade;
uniform vec2  u_shift;   // camera motion in uv space
void main() {
  vec3 c = texture(u_tex, v_uv + u_shift).rgb;
  o_col = vec4(max(vec3(0.0), c * u_fade - 0.0016), 1.0);
}`
