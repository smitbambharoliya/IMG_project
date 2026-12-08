const { parentPort, workerData } = require('worker_threads');
const { scanSingleRoot, getAvailableWindowsDrives } = require('../shared/scanner.cjs');

let cancelled = false;
parentPort?.on('message', (msg) => {
  if (msg?.type === 'cancel') {
    cancelled = true;
  }
});

async function run() {
  const roots =
    Array.isArray(workerData?.roots) && workerData.roots.length > 0
      ? workerData.roots
      : getAvailableWindowsDrives();

  const existingMap = workerData?.existingMap || {};
  const minImageBytes = workerData?.minImageBytes ?? 10 * 1024;
  const results = [];
  let totalFilesSoFar = 0;

  for (const rootDir of roots) {
    if (cancelled) break;

    const rootResult = await scanSingleRoot(rootDir, {
      minImageBytes,
      existingMap,
      shouldCancel: () => cancelled,
      onProgress: ({ filesFound, currentFolder }) => {
        parentPort?.postMessage({
          type: 'progress',
          filesFound: totalFilesSoFar + filesFound,
          currentFolder,
        });
      },
    });

    totalFilesSoFar += rootResult.files.length;
    results.push(rootResult);
  }

  parentPort?.postMessage({
    type: cancelled ? 'cancelled' : 'done',
    results,
  });
}

run().catch((err) => {
  parentPort?.postMessage({ type: 'error', error: err.message });
});
