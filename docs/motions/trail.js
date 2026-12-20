import * as T from '../vendor/three/core.js';

// The eleven points of a strike are in world millimetres at presentation
// frames [hit - 10, hit]. Sampling them directly also supports reverse scrubs.
const span = 7.25, steps = 29;
const profile = [-1, -.88, -.8, -.74, -.43, 0, .49, .81, .87, .93, 1];
const intensity = [0, .12, .61, .16, .083, .043, .063, .098, .36, .06, 0];
const smooth = x => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};

function sample(points, t, out) {
  const last = points.length - 1;
  const i = Math.max(0, Math.min(last - 1, Math.floor(t)));
  const u = t - i, w = 1 - u;
  const a = points[Math.max(0, i - 1)], b = points[i];
  const c = points[i + 1], d = points[Math.min(last, i + 2)];
  for (let j = 0; j < 3; j++) {
    const m = .5 * (c[j] - a[j]), n = .5 * (d[j] - b[j]);
    out.setComponent(j, .001 * (b[j] * (1 + 2*u) * w*w + c[j] * (1 + 2*w) * u*u
      + u*w * (w*m - u*n)));
  }
}

export function createTrail(parent) {
  const width = profile.length, vertices = (steps + 1) * width;
  const xyz = new Float32Array(vertices * 3), rgba = new Float32Array(vertices * 4);
  const geo = new T.BufferGeometry(), indices = [];
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < width - 1; j++) {
      const a = i * width + j, b = a + width;
      indices.push(a, b, b+1, a, b+1, a+1);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.BufferAttribute(rgba, 4));
  const material = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, side: T.DoubleSide, forceSinglePass: true,
    depthTest: true, depthWrite: false
  });
  const strip = new T.Mesh(geo, material);
  strip.name = 'pre-contact-air-ribbon';
  strip.renderOrder = 6;
  strip.frustumCulled = false;
  strip.visible = false;
  parent.add(strip);
  const line = Array.from({length: steps + 1}, () => new T.Vector3());
  const tangent = new T.Vector3(), eye = new T.Vector3(), side = new T.Vector3();
  const previous = new T.Vector3(), point = new T.Vector3();

  return function trail(clip, display, camera) {
    strip.visible = false;
    if (display == null || !clip?.fx?.hits) return;
    const event = clip.fx.hits.find(h => h.trail?.length === 11 &&
      display < h.frame && display > h.frame - 10);
    if (!event) return;
    const now = 10 + display - event.frame, duration = Math.min(now, span);
    const foot = event.link === 6 || event.link === 12;
    const halfWidth = foot ? .076 : .055;
    const hot = smooth((now - 7) / 3);
    for (let i = 0; i <= steps; i++) {
      sample(event.trail, now - duration * (1 - i / steps), line[i]);
    }
    // In a head-on view, attenuate foreshortened paths so a ribbon never
    // collapses into a bright disc over the hand. Keep its edges continuous.
    let peak = 0;
    previous.set(0, 0, 0);
    for (let i = 0; i <= steps; i++) {
      const a = Math.max(0, i-1), b = Math.min(steps, i+1), u = i/steps;
      tangent.subVectors(line[b], line[a]);
      eye.subVectors(camera.position, line[i]).normalize();
      side.crossVectors(eye, tangent);
      const speed = side.length() * 60 * steps / ((b-a) * duration);
      side.normalize();
      if (side.dot(previous) < 0) side.negate();
      if (side.lengthSq()) previous.copy(side);
      const strength = smooth((speed - .75) / 5.8) * smooth(now / 2.5);
      const fade = strength * smooth(u / .8) * (1 - smooth((u - .91) / .09));
      peak = Math.max(peak, fade);
      const radius = halfWidth * (.18 + .82 * strength) * Math.sqrt(u) *
        (1 - .51 * smooth((u - .8) / .2));
      const amber = hot * smooth((u - .53) / .44);
      for (let j = 0; j < width; j++) {
        const k = i * width + j;
        point.copy(line[i]).addScaledVector(side, radius * profile[j]).toArray(xyz, k * 3);
        rgba[4*k] = .27 + .21*u + .52*amber;
        rgba[4*k+1] = .65 + .17*u - .19*amber;
        rgba[4*k+2] = 1 - .7*amber;
        rgba[4*k+3] = fade * intensity[j];
      }
    }
    strip.visible = peak > .008;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
}
