"use client";

import * as React from "react";

/*
 * Nền gạch kính cho đầu trang: các ô lớn màu trắng xám nhìn theo phối cảnh, bóng xanh xám trôi bên
 * dưới, ô gần con trỏ nhô lên. Lật ngược so với một mặt sàn: gạch to ở trên, nhỏ dần và tan vào nền trang ở dưới.
 * Tự viết bằng WebGL - lấy ý tưởng từ "Spectral Tiles" của React Bits Pro, không dùng mã của họ.
 */

const VERTEX = `attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uIntro;
uniform float uTile;
uniform vec3 uPointer; // xy: vị trí (gốc trên trái), z: độ mạnh
uniform float uDark;

// Điểm trên màn hình -> điểm trên mặt gạch; càng xuống dưới càng xa
vec2 ground(vec2 uv) {
  float depth = 1.0 / (1.75 - uv.y);
  return vec2((uv.x - 0.5) * (uRes.x / uRes.y) * depth, depth * 1.45);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float spot(vec2 g, vec2 at, float tight) {
  vec2 d = g - at;
  return exp(-dot(d, d) * tight);
}

// Vài vùng bóng xanh xám trôi chậm dưới mặt kính
float shadows(vec2 g) {
  float t = uTime * 0.2;
  float wide = max(uRes.x / uRes.y, 0.8) * 0.5;
  float sum = spot(g, vec2((-0.7 + 0.4 * sin(t * 1.1)) * wide, 1.15 + 0.25 * cos(t * 0.8)), 6.0);
  sum += spot(g, vec2((0.65 + 0.4 * cos(t * 0.7)) * wide, 1.05 + 0.3 * sin(t * 1.3)), 8.0);
  sum += 0.8 * spot(g, vec2(0.8 * sin(t * 0.5 + 4.0) * wide, 1.6 + 0.3 * sin(t * 0.9 + 1.0)), 4.0);
  return clamp(sum, 0.0, 1.0);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);
  vec2 g = ground(uv);
  float drift = uTime * 0.035;

  // Xoay để ô thành hình thoi hơi lệch
  mat2 turn = mat2(0.766, -0.643, 0.643, 0.766);
  vec2 r = turn * g / uTile;
  r.y += drift;
  vec2 id = floor(r);
  vec2 f = fract(r) - 0.5;
  float rnd = hash(id);
  vec2 centre = mat2(0.766, 0.643, -0.643, 0.766) * (id + 0.5 - vec2(0.0, drift)) * uTile;

  // Ô gần con trỏ, và thỉnh thoảng một ô bất kỳ, nhô lên
  vec2 away = (centre - ground(uPointer.xy)) / uTile;
  float lift = uPointer.z * exp(-dot(away, away) * 0.5);
  lift += 0.5 * step(0.8, rnd) * max(0.0, sin(uTime * 0.6 + rnd * 40.0));
  lift = clamp(lift, 0.0, 1.0);

  float aa = max(fwidth(r.x), fwidth(r.y));
  vec2 shifted = f + vec2(0.025, -0.025) * lift;
  vec2 q = abs(shifted) - (0.479 - 0.1);
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.1;
  float tile = 1.0 - smoothstep(-aa, aa, sd);

  float shade = shadows(g);
  float edge = smoothstep(-0.3, 0.0, sd); // 0 ở giữa ô, 1 ở mép
  // Bóng đổ từ một cạnh vào trong, chỉ đậm ở vài ô
  float side = hash(id + 11.0) > 0.35 ? -f.y : f.x;
  float band = smoothstep(-0.05, 0.47, side);
  float pick = smoothstep(0.3, 0.85, hash(id + 3.0));
  float rim = smoothstep(-0.03, -0.018, sd) * (1.0 - smoothstep(-0.008, 0.0, sd));

  vec3 page = mix(vec3(0.961, 0.965, 0.973), vec3(0.066, 0.075, 0.086), uDark);
  vec3 glass = mix(vec3(0.969, 0.970, 0.974), vec3(0.096, 0.106, 0.124), uDark);
  vec3 seam = mix(vec3(0.899, 0.902, 0.911), vec3(0.040, 0.046, 0.056), uDark);
  vec3 tint = mix(vec3(0.690, 0.722, 0.818), vec3(0.230, 0.270, 0.380), uDark);
  vec3 shine = mix(vec3(1.0), vec3(0.23, 0.25, 0.30), uDark);

  vec3 face = glass + (rnd - 0.5) * 0.012;
  face = mix(face, tint, shade * (0.1 + 0.9 * pick * band * band));
  face = mix(face, shine, rim * 0.5 + lift * (1.0 - edge) * 0.35);
  // Thỉnh thoảng một ô lõm xuống, phẳng và xám hơn
  face = mix(face, seam, step(0.94, hash(id + 7.0)) * 0.8 * (1.0 - lift));

  vec3 gap = mix(seam, shine, shade * 0.55);
  // Ô nhô lên đổ bóng vào khe
  gap = mix(gap, tint, lift * 0.6);
  // Viền mảnh quanh ô cho rõ khối
  face = mix(face, seam, smoothstep(-0.012, 0.0, sd) * 0.3);

  vec3 col = mix(gap, face, tile);
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.012;

  // Xa thì tan vào nền trang; lúc mở trang gạch hiện dần từ trên xuống
  float fog = smoothstep(0.38, 0.96, uv.y);
  col = mix(col, page, fog);
  float alpha = (1.0 - smoothstep(0.72, 1.0, uv.y)) * clamp(uIntro * 2.2 - uv.y, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Tự dừng khi ra khỏi màn hình; giảm chuyển động thì vẽ một khung đứng yên; không có WebGL thì để trống. */
export function GlassTiles({ dark, paused, flip = false }: { dark: boolean; paused: boolean; flip?: boolean }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const settings = React.useRef({ dark, paused });
  const wake = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    settings.current = { dark, paused };
    wake.current();
  }, [dark, paused]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false });
    if (!canvas || !gl || !gl.getExtension("OES_standard_derivatives")) return;
    const program = createProgram(gl);
    if (!program) return;

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      res: at("uRes"),
      time: at("uTime"),
      intro: at("uIntro"),
      tile: at("uTile"),
      pointer: at("uPointer"),
      dark: at("uDark"),
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: 0.5, y: 0.3, strength: 0, target: 0 };
    let time = 7;
    let intro = reduce ? 1 : 0;
    let last = 0;
    let frame = 0;
    let visible = true;
    let ratio = 1;

    const draw = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const moving = !reduce && !settings.current.paused;
      if (moving) {
        time += dt;
        intro = Math.min(1, intro + dt / 1.4);
        pointer.strength += (pointer.target - pointer.strength) * Math.min(1, dt * 6);
      } else if (intro < 1) intro = 1;

      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.intro, intro);
      // Cạnh gạch khoảng 225px trên máy tính, nhỏ lại trên điện thoại
      const tilePx = Math.min(225, Math.max(135, canvas.clientWidth * 0.16));
      gl.uniform1f(u.tile, (tilePx * ratio) / canvas.height);
      gl.uniform3f(u.pointer, pointer.x, pointer.y, pointer.strength);
      gl.uniform1f(u.dark, settings.current.dark ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (moving && visible && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      if (frame) return;
      last = 0;
      frame = requestAnimationFrame(draw);
    };
    wake.current = start;

    const resize = new ResizeObserver(() => {
      ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      gl.viewport(0, 0, canvas.width, canvas.height);
      start();
    });
    resize.observe(canvas);
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start();
    });
    onScreen.observe(canvas);

    const onPointer = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      pointer.target = x >= 0 && x <= 1 && y >= 0 && y <= 1 ? 1 : 0;
      if (pointer.target) Object.assign(pointer, { x, y });
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", start);

    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      resize.disconnect();
      onScreen.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", start);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  // flip: gạch to nằm dưới, tan dần lên trên (cuối trang)
  return (
    <canvas ref={canvasRef} aria-hidden className={`absolute inset-0 block size-full ${flip ? "-scale-y-100" : ""}`} />
  );
}
