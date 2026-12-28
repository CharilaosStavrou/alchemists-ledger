/** A model as it was before it was packed, see art/shut.mjs. A server may have unpacked it on the way: then it does not begin with the mark of gzip any more. */
export async function opened(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const [a, b] = new Uint8Array(bytes, 0, 2)
  if (a !== 0x1f || b !== 0x8b) return bytes
  if (typeof DecompressionStream === 'function') return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  // Only a few older browsers need this, and only they fetch it.
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js')
  return gunzipSync(new Uint8Array(bytes)).slice().buffer as ArrayBuffer
}
