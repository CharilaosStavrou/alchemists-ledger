import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { roomSeen } from '../art/light'
import { bubbly } from '../fx/noise'
import { useLevel } from '../quality'
import { bare } from '../runtime'
import { light, SKY, skyNow } from './sky'

/**
 * Old glass: small panes, none quite flat, each showing the valley a little differently.
 * In the rain, drops gather on it and run down, and every drop shows the world upside down, as real ones do.
 */
export function usePanes(): THREE.ShaderMaterial {
  const gl = useThree((s) => s.gl)
  const level = useLevel()
  const material = useMemo(() => {
    const { mirror } = roomSeen(gl)
    return new THREE.ShaderMaterial({
      defines: { ...(level === 'low' ? { PLAIN: '' } : {}), ...(bare ? { BARE: '' } : {}) },
      uniforms: { ...skyNow, mirror: { value: mirror }, bubbly: { value: bubbly }, wet: { value: 0 }, gust: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vPlace, vTilt; varying float vShade;
        attribute vec3 color;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.0); vPlace = p.xyz; vShade = color.g;
          vTilt = mat3(modelMatrix) * normal;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY}
        uniform sampler2D mirror, bubbly; uniform float wet, gust; varying vec3 vPlace, vTilt; varying float vShade;
        float own(vec2 i) { return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); }

        /**
         * Water on the glass, in metres along and up it. xy is which way it bends the view, z how much of the pane it covers.
         * 'fine' is how large one pixel is there: what is smaller than a pixel melts into a wet blur instead of glittering.
         */
        vec3 drops(vec2 w, float fine) {
          // A film of water that keeps running: it draws the view out downward.
          float film = texture2D(cloudy, vec2(w.x * 5.3 + gust * 0.2 * w.y, w.y * 0.75 + skyTime * 0.21)).g - 0.5, film2 = texture2D(cloudy, vec2(w.x * 13.0, w.y * 1.6 + skyTime * 0.37)).b - 0.5;
          vec3 sum = vec3(film * 0.115 + film2 * 0.085, film * 0.05 - 0.02, 0.10) * wet;
          // Beads that stay where they fell, and dry or are washed away one by one.
          float near = smoothstep(0.0034, 0.0012, fine);
          if (near > 0.0) {
            vec2 q = w * 3.4;
            vec4 bead = texture2D(bubbly, q);
            float life = fract(bead.b * 7.31 + skyTime * (0.018 + bead.b * 0.03)), there = near * smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.75, life) * step(fract(bead.b * 3.7), 0.18 + wet * 0.5);
            float e = 0.0035, r = texture2D(bubbly, q + vec2(e, 0.0)).r - bead.r, u = texture2D(bubbly, q + vec2(0.0, e)).r - bead.r;
            sum += vec3(vec2(r, u) * -2.2, smoothstep(0.10, 0.45, bead.r)) * there;
          }
          // Larger ones that hang, let go, run down and leave a track.
          for (int k = 0; k < 3; k++) {
            float s = float(k), wide = 0.066 - 0.017 * s, u = w.x / wide + s * 0.37;
            float column = floor(u), a = own(vec2(column, s)), b = own(vec2(column, s + 7.0));
            if (a > 0.20 + wet * 0.72) continue;
            // Down in jerks: it waits, slips, and waits again. Wind drives it sideways.
            float clock = skyTime * (0.07 + b * 0.10) * (0.6 + wet * 0.7) + a * 17.0, turn = floor(clock), t = fract(clock);
            float head = 1.10 - (t + sin(t * 25.1 + a * 9.0) * 0.030) * 1.45;
            float wander = (texture2D(cloudy, vec2(a * 3.1 + turn * 0.17, w.y * 0.45)).r - 0.5) * 0.9 + gust * 0.30 * (0.5 - w.y);
            float x = (fract(u) - 0.5 - clamp(wander * 0.55, -0.34, 0.34)) * wide, y = w.y - head;
            float size = 0.0052 + 0.0042 * own(vec2(column, turn + s * 3.0)), shown = size / (size + fine * 1.2);
            // The drop is round below and drawn out above.
            float tall = y > 0.0 ? size * 2.4 : size, body = smoothstep(1.0, 0.55, length(vec2(x / size, y / tall)));
            float reach = size * 0.75 + fine;
            float track = smoothstep(reach, reach * 0.25, abs(x)) * smoothstep(0.0, 0.02, y) * exp(-max(y, 0.0) * 3.4) * (0.55 + 0.45 * step(0.45, texture2D(bubbly, vec2(a * 5.0, w.y * 3.2)).r));
            float bend = clamp(x / size, -1.0, 1.0);
            sum += vec3(vec2(-bend, clamp(-y / tall, -1.0, 1.0)) * body * 0.42 + vec2(-clamp(x / reach, -1.0, 1.0) * 0.26, 0.03) * track * (1.0 - body), max(body, track * 0.8)) * shown;
          }
          return vec3(sum.xy, min(sum.z, 1.0));
        }

        void main() {
          #ifdef BARE
            gl_FragColor = vec4(mix(skyLow, skyHigh, clamp(vPlace.y - 1.4, 0.0, 1.0)), 1.0);
          #else
          vec3 ray = normalize(vPlace - cameraPosition);
          bool west = vPlace.x < -3.0;
          vec3 out_ = west ? vec3(-1.0, 0.0, 0.0) : vec3(0.0, 0.0, -1.0), along = west ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec2 w = west ? vec2(vPlace.z, vPlace.y - 1.38) : vec2(vPlace.x, vPlace.y - 1.33);
          // Blown glass is never flat: each pane leans its own way, and waves run through it.
          vec2 tilt = vec2(dot(vTilt, along), vTilt.y) * 0.13;
          #ifndef PLAIN
            vec2 wave = texture2D(cloudy, w * 1.9 + vShade * 7.0).rg - 0.5;
            tilt += wave * vec2(0.030, 0.050);
          #endif
          vec3 water = vec3(0.0);
          #ifndef PLAIN
            if (wet > 0.01) water = drops(w, max(length(dFdx(w)), length(dFdy(w))));
          #endif
          // The workshop stands above the valley. The view is widened a little, so that from across the room there is sky as well.
          vec3 d = ray + (ray - out_ * dot(ray, out_)) * 0.95 + along * tilt.x + vec3(0.0, 0.105 + tilt.y, 0.0);
          d += (along * water.x + vec3(0.0, water.y, 0.0)) * 0.95;
          vec3 c = skyAt(normalize(d));
          // Seen through: green at the lead, paler where dust and years lie on it.
          float dust = texture2D(cloudy, w * 0.9 + 0.2).b;
          c *= vec3(0.90, 0.96, 0.92) * (0.74 + 0.24 * vShade) * (0.92 + 0.12 * dust);
          c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * 1.02 + 0.004, 0.03 + 0.05 * dust);
          // Water gathers a little of the bright sky, and is dark at its edge.
          c = mix(c, skyLow * 0.62 + c * 0.32, water.z * 0.26);
          // The fire and the candles, mirrored.
          vec3 n = normalize(-out_ + along * (tilt.x * 0.8 + water.x * 0.7) + vec3(0.0, tilt.y * 0.8 + water.y * 0.7, 0.0)), back = reflect(ray, n);
          float k = 0.022 + 0.7 * pow(1.0 - clamp(-dot(ray, n), 0.0, 1.0), 5.0);
          c += textureLod(mirror, vec2(atan(back.z, back.x) * 0.1591549 + 0.5, asin(clamp(back.y, -1.0, 1.0)) * 0.3183099 + 0.5), 1.5).rgb * k * (0.75 + water.z * 1.6);
          gl_FragColor = vec4(c, 1.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  }, [gl, level])
  useFrame(() => {
    material.uniforms.wet!.value = Math.min(1, light.numbers.rain * 1.1)
    material.uniforms.gust!.value = light.numbers.wind
  })
  return material
}
