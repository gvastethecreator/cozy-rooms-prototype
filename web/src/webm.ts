// MediaRecorder writes WebM without a duration (it streams), so players cannot seek or show the length. This adds the
// Duration element to the Segment Info, in the first bytes: the rest of the file is copied as it is (Chrome writes no cues).

const INFO = [0x15, 0x49, 0xa9, 0x66], DURATION = [0x44, 0x89];

const find = (b: Uint8Array, id: number[], from = 0, to = b.length) => {
  for (let i = from; i <= to - id.length; i++) if (id.every((x, k) => b[i + k] === x)) return i;
  return -1;
};

/** The same video with its length (`ms`) written in; unchanged if it is not the expected shape. */
export async function withDuration(video: Blob, ms: number): Promise<Blob> {
  const head = new Uint8Array(await video.slice(0, 4096).arrayBuffer());
  const at = find(head, INFO);
  if (at < 0) return video;
  const width = 8 - Math.floor(Math.log2(head[at + 4] || 1)); // the size's length, from its first bit
  if (width > 8) return video;
  let size = head[at + 4] & (0xff >> width);
  for (let k = 1; k < width; k++) size = size * 256 + head[at + 4 + k];
  const body = at + 4 + width;
  if (body + size > head.length || find(head, DURATION, body, body + size) >= 0) return video;
  // Duration is a float in TimecodeScale units: Chrome uses the default, a millisecond.
  const duration = new Uint8Array(11);
  duration.set([...DURATION, 0x88]);
  new DataView(duration.buffer).setFloat64(3, ms);
  const grown = new Uint8Array(width);
  let n = size + duration.length;
  for (let k = width - 1; k >= 0; k--) { grown[k] = n & 0xff; n = Math.floor(n / 256); }
  grown[0] |= 0x80 >> (width - 1);
  if (n > 0 || grown[0] >> (8 - width) !== 1) return video; // does not fit in the same length
  return new Blob([head.slice(0, at + 4), grown, head.slice(body, body + size), duration, head.slice(body + size), video.slice(head.length)], { type: video.type });
}
