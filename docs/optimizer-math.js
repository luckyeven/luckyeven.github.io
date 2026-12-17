// Double-precision teaching model. Matrices use [output][input] order.
// Gradients are supplied by the caller. No step mutates an earlier snapshot.
function shape(x, rows, cols) {
  if (!Array.isArray(x) || !x.length || !Array.isArray(x[0]) || !x[0].length)
    throw new TypeError('请传入非空二维矩阵');
  const h = x.length, w = x[0].length;
  if (rows !== undefined && (h !== rows || w !== cols))
    throw new RangeError('矩阵形状不一致');
  for (const row of x) {
    if (!Array.isArray(row) || row.length !== w) throw new RangeError('矩阵各行长度不一致');
    for (const v of row) if (!Number.isFinite(v)) throw new TypeError('矩阵含非有限数值');
  }
  return [h, w];
}

const map = (x, fn) => x.map((row, i) => row.map((v, j) => fn(v, i, j)));
const add = (x, y, a, b) => map(x, (v, i, j) => a*v + b*y[i][j]);
const transpose = x => x[0].map((_, j) => x.map(row => row[j]));
function multiply(x, y) {
  return x.map(row => y[0].map((_, j) => row.reduce((sum, v, k) => sum + v*y[k][j], 0)));
}

// Separating the maximum entry avoids overflow in ||x||_F and in the 2×2 determinant.
function rescale(x) {
  let scale = 0;
  for (const row of x) for (const v of row) scale = Math.max(scale, Math.abs(v));
  return {scale, unit: map(x, v => scale ? v/scale : 0)};
}

function spectrum(matrix) {
  shape(matrix, 2, 2);
  const {scale, unit} = rescale(matrix);
  const [[a,b],[c,d]] = unit;
  const p = Math.hypot(a+d, b-c), q = Math.hypot(a-d, b+c);
  const largest = (p+q)/2, det = a*d-b*c;
  const smallest = largest ? Math.abs(det)/largest : 0;
  return {a,b,c,d,p,q,scale,largest,smallest,det};
}

export function singular2(matrix) {
  const {scale, largest, smallest} = spectrum(matrix);
  return [largest*scale, smallest*scale];
}

// Exact polar reference U_r V_r^T on the numerical support, including reflections.
// For rank one the only nonzero singular value is the Frobenius norm.
export function polar2(matrix) {
  const {a,b,c,d,p,q,largest,smallest,det} = spectrum(matrix);
  if (!largest) return [[0,0],[0,0]];
  if (smallest <= 2*Number.EPSILON*largest) return [[a/largest,b/largest],[c/largest,d/largest]];
  if (det > 0) return [[(a+d)/p,(b-c)/p],[(c-b)/p,(a+d)/p]];
  return [[(a-d)/q,(b+c)/q],[(b+c)/q,(d-a)/q]];
}

// The Muon quintic flattens the spectrum approximately. Its output is not polar2().
export function nsPath(matrix, steps=5) {
  const [rows, cols] = shape(matrix);
  if (!Number.isSafeInteger(steps) || steps < 0) throw new RangeError('迭代次数须为非负整数');
  const {scale, unit} = rescale(matrix);
  let normSq = 0;
  for (const row of unit) for (const v of row) normSq += v*v;
  const norm = Math.sqrt(normSq);
  // X_0 = matrix / max(||matrix||_F, 1e-7).
  let x = scale*norm < 1e-7 ? map(matrix, v => v/1e-7) : map(unit, v => v/norm);
  const path = [x];
  const tall = rows > cols;
  if (tall) x = transpose(x); // Form the smaller of XX^T and X^TX.
  for (let k=0; k<steps; k++) {
    const a = multiply(x, transpose(x));
    const b = add(a, multiply(a, a), -4.775, 2.0315);
    x = add(x, multiply(b, x), 3.4445, 1);
    path.push(tall ? transpose(x) : x);
  }
  return path;
}

export function trace(grads, {
  method='adam', initial, lr=.01, beta1=.9, beta2=.999, eps=1e-8,
  decay=0, momentum=.95, nesterov=true, steps=5, scale='original'
}={}) {
  if (!['sgd','momentum','adam','adamw','muon'].includes(method)) throw new RangeError('未知优化器');
  if (![lr,beta1,beta2,eps,decay,momentum].every(Number.isFinite) ||
      lr < 0 || decay < 0 || eps <= 0 || beta1 < 0 || beta1 >= 1 ||
      beta2 < 0 || beta2 >= 1 || momentum < 0 || momentum > 1)
    throw new RangeError('请核对学习率、衰减、动量和数值稳定项');
  if (!Array.isArray(grads)) throw new TypeError('请传入梯度序列');
  if (!grads.length) return [];
  const [rows, cols] = shape(grads[0]);
  if (initial !== undefined) shape(initial, rows, cols);
  const zero = map(grads[0], () => 0);
  let w = initial ?? zero, m = zero, v = zero, buffer = zero;
  const decoupled = method === 'adamw' || method === 'muon';
  let factor = 1;
  if (method === 'muon') {
    if (scale === 'original') factor = Math.sqrt(Math.max(1, rows/cols));
    else if (scale === 'match_rms_adamw') factor = .2*Math.sqrt(Math.max(rows, cols));
    else throw new RangeError('未知 Muon 学习率缩放方式');
  }
  return grads.map((grad, index) => {
    shape(grad, rows, cols);
    // Coupled L2 enters the gradient before momentum and adaptive moments.
    const g = add(grad, w, 1, decoupled ? 0 : decay);
    let dir = g, state = {};
    if (method === 'adam' || method === 'adamw') {
      const t = index+1;
      m = add(m, g, beta1, 1-beta1);
      v = add(v, map(g, z => z*z), beta2, 1-beta2);
      const mHat = map(m, z => z/(1-beta1**t));
      const vHat = map(v, z => z/(1-beta2**t));
      dir = map(mHat, (z,i,j) => z/(Math.sqrt(vHat[i][j])+eps));
      state = {m, v, mHat, vHat};
    } else if (method === 'momentum' || method === 'muon') {
      buffer = add(buffer, g, momentum, 1);
      if (method === 'momentum') {
        dir = buffer;
        state = {buffer};
      } else {
        const pre = nesterov ? add(g, buffer, 1, momentum) : buffer;
        dir = nsPath(pre, steps).at(-1);
        state = {buffer, pre, factor};
      }
    }
    // Only the direction gets shape scaling. Decay always uses the base rate.
    const delta = add(dir, w, -lr*factor, decoupled ? -lr*decay : 0);
    w = add(w, delta, 1, 1);
    shape(w, rows, cols);
    return {w, delta, dir, ...state};
  });
}
