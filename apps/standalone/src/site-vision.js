export async function vision(resolver, far) {
  const dir = new URL('vision/', document.baseURI).href
  return {
    workerUrl: dir + 'detect.js',
    wasm: await resolver.forVisionTasks(dir.slice(0, -1)),
    baseOptions: { modelAssetPath: dir + (far ? 'pose.task' : 'hand.task') },
  }
}
