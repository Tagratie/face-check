// The second network: it looks closer than the first one and takes longer. This file runs in its own thread, so the animations stay smooth. vision.js starts it and asks it.
import * as ort from './vendor/ort/ort.js';

const SHAPE = [1, 3, 224, 224], N = 3*224*224;
let net;
async function start(wasm, model) {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.logLevel = 'error';
  net = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
// views: the same cut-outs the first network gets, one after the other. The answers are averages over them: how close a man's and a woman's face comes to the examples.
async function look(views) {
  const n = views.length/N, sum = [0, 0];
  for (let i = 0; i < n; i++) { const { out } = await net.run({ face: new ort.Tensor('float32', views.slice(i*N, (i+1)*N), SHAPE) }); sum[0] += out.data[0]/n; sum[1] += out.data[1]/n; }
  return sum;
}
onmessage = async ({ data: { id, wasm, model, views } }) => {
  try { postMessage({ id, v: await (model ? start(wasm, model) : look(views)) }); } catch (e) { postMessage({ id, error: String(e) }); }
};
