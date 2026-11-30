// Copy of the handoff's tools/bench-worker.mjs (sha256 aa153465...d5f7); only the import path changes, to the repo's own src/kernels/e19.js.
import {parentPort,workerData} from 'node:worker_threads';import {benchmarkStencil} from '../../../src/kernels/e19.js';
const out=[];for(const job of workerData.jobs){const t=performance.now();const r=benchmarkStencil(256,400);out.push({job,...r,elapsed_ms:performance.now()-t});}parentPort.postMessage(out);
