import { unzlibSync } from 'fflate';

export interface RawIntensityImage {
  width: number;
  height: number;
  bitDepth: 8 | 16;
  channels: 1 | 3;
  /** Row-major original unsigned samples; RGB components are interleaved. */
  data: Uint8Array | Uint16Array;
}

function fail(reason: string): never {
  throw new Error(`Raw fluorescence image: ${reason}`);
}

function allocate(width: number, height: number, bits: number, channels: number): RawIntensityImage {
  // A grayscale byte can require four more bytes for its RGBA display and four for nucleus labelling.
  // Bound *pixels*, not just source bytes, and reject oversize planes without resampling.
  if (!Number.isSafeInteger(width * height) || width <= 0 || height <= 0 ||
      width > 32767 || height > 32767 || width * height > 32 * 1024 * 1024) {
    fail('invalid dimensions or image exceeds 32 Mi pixels / 32,767 pixels per edge');
  }
  if ((bits !== 8 && bits !== 16) || (channels !== 1 && channels !== 3)) fail('expected 8/16-bit grayscale or RGB');
  const size = width * height * channels;
  return { width, height, channels, bitDepth: bits, data: bits === 16 ? new Uint16Array(size) : new Uint8Array(size) };
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** fflate validates DEFLATE syntax. Also require the exact size and zlib's Adler-32 trailer. */
function inflateExactly(bytes: Uint8Array, length: number): Uint8Array {
  if (bytes.length < 6) fail('truncated zlib stream');
  const result = unzlibSync(bytes, { out: new Uint8Array(length + 1) });
  if (result.length !== length) fail('incorrect decompressed size');
  let a = 1;
  let b = 0;
  for (let i = 0; i < result.length;) {
    const limit = Math.min(i + 5552, result.length);
    while (i < limit) { a += result[i++]; b += a; }
    a %= 65521;
    b %= 65521;
  }
  if (b * 65536 + a !== view(bytes).getUint32(bytes.length - 4)) fail('zlib checksum mismatch');
  return result;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let j = 0; j < 8; j++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const n of bytes) crc = crcTable[(crc ^ n) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function paeth(left: number, above: number, diagonal: number) {
  const p = left + above - diagonal;
  const a = Math.abs(p - left), b = Math.abs(p - above), c = Math.abs(p - diagonal);
  return a <= b && a <= c ? left : b <= c ? above : diagonal;
}

function decodePng(bytes: Uint8Array): RawIntensityImage {
  const v = view(bytes);
  if (v.byteLength < 33 || v.getUint32(4) !== 0x0d0a1a0a) fail('bad PNG header');
  let image: RawIntensityImage | undefined;
  let components = 0;
  const blocks: Uint8Array[] = [];
  let ended = false;
  for (let pos = 8; pos < bytes.length;) {
    if (pos + 12 > bytes.length) fail('truncated PNG chunk');
    const size = v.getUint32(pos);
    const start = pos + 8, end = start + size;
    if (end + 4 > bytes.length) fail('truncated PNG chunk');
    const name = String.fromCharCode(...bytes.subarray(pos + 4, start));
    if (crc32(bytes.subarray(pos + 4, end)) !== v.getUint32(end)) fail('PNG chunk checksum mismatch');
    if (name === 'IHDR') {
      if (pos !== 8 || size !== 13) fail('invalid PNG IHDR');
      const color = bytes[start + 9];
      if (![0, 2, 4, 6].includes(color) || bytes[start+10] || bytes[start+11] || bytes[start+12]) {
        fail('only non-interlaced grayscale/RGB PNG supported');
      }
      const channels = color === 0 || color === 4 ? 1 : 3;
      components = channels + (color >= 4 ? 1 : 0);
      image = allocate(v.getUint32(start), v.getUint32(start + 4), bytes[start + 8], channels);
    } else if (!image) fail('missing PNG IHDR');
    else if (name === 'acTL' || name === 'fcTL' || name === 'fdAT' || name === 'tRNS') fail('animated or transparent PNG unsupported');
    else if (name === 'IDAT') blocks.push(bytes.subarray(start, end));
    else if (name === 'IEND') {
      if (size !== 0 || end + 4 !== bytes.length) fail('invalid PNG end');
      ended = true;
    } else if (name !== 'PLTE' && !(bytes[pos + 4] & 32)) fail('unknown critical PNG chunk');
    pos = end + 4;
  }
  if (!ended || !image || !blocks.length) fail('incomplete PNG');
  const packed = new Uint8Array(blocks.reduce((n, block) => n + block.length, 0));
  let offset = 0;
  for (const block of blocks) { packed.set(block, offset); offset += block.length; }
  const stride = components * (image.bitDepth / 8), row = stride * image.width;
  const scan = inflateExactly(packed, (row + 1) * image.height);
  const samples = view(scan);
  const max = 2 ** image.bitDepth - 1;
  let dst = 0;
  for (let y = 0; y < image.height; y++) {
    const base = y * (row + 1) + 1, filter = scan[base - 1];
    if (filter > 4) fail('invalid PNG row filter');
    for (let x = 0; x < row && filter; x++) {
      const i = base + x;
      const left = x >= stride ? scan[i - stride] : 0;
      const above = y > 0 ? scan[i - row - 1] : 0;
      const diagonal = y > 0 && x >= stride ? scan[i - row - 1 - stride] : 0;
      const delta = filter === 1 ? left : filter === 2 ? above : filter === 3 ? (left + above) >>> 1 : paeth(left, above, diagonal);
      scan[i] += delta;
    }
    for (let x = 0; x < image.width; x++) {
      for (let c = 0; c < components; c++) {
        const i = base + x * stride + c * (image.bitDepth / 8);
        const value = image.bitDepth === 16 ? samples.getUint16(i) : scan[i];
        if (c < image.channels) image.data[dst++] = value;
        else if (value !== max) fail('non-opaque alpha is unsupported');
      }
    }
  }
  return image;
}

function decodePackBits(bytes: Uint8Array, size: number) {
  const result = new Uint8Array(size);
  let i = 0, output = 0;
  while (i < bytes.length) {
    const code = bytes[i++];
    if (code === 128) continue;
    const count = code < 128 ? code + 1 : 257 - code;
    const consumed = code < 128 ? count : 1;
    if (i + consumed > bytes.length || output + count > size) fail('bad TIFF PackBits run');
    if (code < 128) result.set(bytes.subarray(i, i + count), output);
    else result.fill(bytes[i], output, output + count);
    i += consumed;
    output += count;
  }
  if (output !== size) fail('incomplete TIFF PackBits strip');
  return result;
}

/** Baseline TIFF LZW is MSB-first and increases code width one entry early. */
function decodeLzw(bytes: Uint8Array, size: number) {
  const result = new Uint8Array(size);
  const parent = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4096);
  let cursor = 0, written = 0, width = 9, next = 258, previous = -1, first = 0;
  while (cursor + width <= bytes.length * 8) {
    let code = 0;
    for (let k = 0; k < width; k++, cursor++) code = code * 2 + ((bytes[cursor >>> 3] >>> (7 - (cursor & 7))) & 1);
    if (code === 256) { next = 258; width = 9; previous = -1; continue; }
    if (code === 257) {
      if (written !== size) fail('incomplete TIFF LZW strip');
      return result;
    }
    if (code > next || (previous < 0 && code > 255)) fail('invalid TIFF LZW code');
    let entry = code, stackSize = 0;
    if (code === next) { stack[stackSize++] = first; entry = previous; }
    while (entry >= 258) {
      stack[stackSize++] = suffix[entry];
      entry = parent[entry];
    }
    first = entry;
    stack[stackSize++] = first;
    if (written + stackSize > size) fail('incorrect TIFF LZW strip length');
    while (stackSize) result[written++] = stack[--stackSize];
    if (previous >= 0 && next < 4096) {
      parent[next] = previous;
      suffix[next++] = first;
      if (next === (1 << width) - 1 && width < 12) width++;
    }
    previous = code;
  }
  return fail('missing TIFF LZW end marker');
}

/** Lossless stripped TIFF only. Parse tags directly so no library display conversion, page selection,
 * orientation correction or 16-to-8-bit mapping can enter the measurement path. */
function decodeTiff(bytes: Uint8Array): RawIntensityImage {
  const v = view(bytes), le = bytes[0] === 73;
  if (bytes.length < 8 || v.getUint16(2, le) !== 42) fail('unsupported TIFF header (classic TIFF required)');
  const offset = v.getUint32(4, le);
  if (offset < 8 || offset + 2 > bytes.length) fail('bad TIFF directory offset');
  const entries = v.getUint16(offset, le), end = offset + 2 + entries * 12;
  if (end + 4 > bytes.length) fail('truncated TIFF directory');
  if (v.getUint32(end, le)) fail('multi-page TIFF is unsupported');
  const tags = new Map<number, number>();
  for (let p = offset + 2; p < end; p += 12) tags.set(v.getUint16(p, le), p);
  function numbers(tag: number, fallback: number[] = []) {
    const p = tags.get(tag);
    if (p === undefined) return fallback;
    const type = v.getUint16(p + 2, le), count = v.getUint32(p + 4, le);
    const size = type === 3 ? 2 : type === 4 ? 4 : 0;
    if (!size || !count || count > 32767) fail(`unsupported TIFF tag ${tag}`);
    const start = count * size <= 4 ? p + 8 : v.getUint32(p + 8, le);
    if (start + count * size > bytes.length) fail('truncated TIFF tag');
    return Array.from({ length: count }, (_, i) => size === 2 ? v.getUint16(start + 2*i, le) : v.getUint32(start + 4*i, le));
  }
  // ImageJ can store contiguous stacks after a SINGLE IFD. OME metadata can also refer to external planes.
  if (tags.has(270)) {
    const p = tags.get(270)!, length = v.getUint32(p+4, le);
    const start = length <= 4 ? p+8 : v.getUint32(p+8, le);
    if (v.getUint16(p+2, le) !== 2 || start + length > bytes.length) fail('invalid TIFF description');
    const description = new TextDecoder().decode(bytes.subarray(start, start + length));
    if ((description.match(/<(?:\w+:)?Image(?:\s|>)/g) ?? []).length > 1 ||
        /(?:^|[\r\n])(?:images|slices|frames|channels)=(?:[2-9]\d*|1\d+)/i.test(description) ||
        /\bSize[ZT]\s*=\s*["'](?:[2-9]\d*|1\d+)/i.test(description) || /<\s*(?:\w+:)?UUID\b/i.test(description)) fail('TIFF stack or external plane metadata');
    const sizeC = /\bSizeC\s*=\s*["'](\d+)/i.exec(description);
    if (sizeC && Number(sizeC[1]) !== numbers(277, [1])[0]) fail('multi-plane OME-TIFF channels');
  }
  if ([322, 323, 324, 325, 330, 32997, 32998].some(tag => tags.has(tag))) fail('tiled, pyramidal or volumetric TIFF unsupported');
  if (numbers(274, [1])[0] !== 1 || numbers(284, [1])[0] !== 1 || numbers(266, [1])[0] !== 1) fail('unsupported TIFF orientation or sample layout');
  if (numbers(339, [1]).some(n => n !== 1)) fail('signed and float TIFF unsupported');
  const channels = numbers(277, [1])[0], bits = numbers(258, [1]);
  const color = numbers(262)[0];
  if ((channels === 1 && color !== 1) || (channels === 3 && color !== 2) || bits.length !== channels || bits.some(n => n !== bits[0])) fail('expected black-is-zero grayscale or chunky RGB TIFF');
  const width = numbers(256)[0], height = numbers(257)[0];
  const image = allocate(width, height, bits[0], channels);
  const compression = numbers(259, [1])[0], predictor = numbers(317, [1])[0];
  if (![1,5,8,32773,32946].includes(compression) || ![1,2].includes(predictor)) fail('supported TIFF compression: uncompressed, LZW, Deflate, or PackBits; predictor 1 or 2');
  const rows = numbers(278, [height])[0], offsets = numbers(273), counts = numbers(279);
  if (!rows || offsets.length !== Math.ceil(height / rows) || counts.length !== offsets.length) fail('incorrect TIFF strip count');
  const rowSamples = width * channels, bytesPerSample = image.bitDepth / 8;
  let dst = 0;
  for (let s = 0; s < offsets.length; s++) {
    if (offsets[s] + counts[s] > bytes.length) fail('truncated TIFF strip');
    const slice = bytes.subarray(offsets[s], offsets[s] + counts[s]);
    const stripSize = Math.min(rows, height - s*rows) * rowSamples * bytesPerSample;
    let strip: Uint8Array = slice;
    if (compression === 5) strip = decodeLzw(slice, stripSize);
    else if (compression === 32773) strip = decodePackBits(slice, stripSize);
    else if (compression !== 1) strip = inflateExactly(slice, stripSize);
    if (strip.length !== stripSize) fail('incorrect TIFF strip length');
    const sv = view(strip);
    for (let j = 0; j < strip.length; j += bytesPerSample) {
      let value = bytesPerSample === 2 ? sv.getUint16(j, le) : strip[j];
      if (predictor === 2 && dst % rowSamples >= channels) value += image.data[dst - channels];
      image.data[dst++] = value;
    }
  }
  return image;
}

export function decodeIntensityImage(input: ArrayBuffer | Uint8Array): RawIntensityImage {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength > 256 * 1024 * 1024) fail('input exceeds 256 MiB');
  if (bytes.length >= 8 && view(bytes).getUint32(0) === 0x89504e47) return decodePng(bytes);
  if (bytes[0] === bytes[1] && (bytes[0] === 73 || bytes[0] === 77)) return decodeTiff(bytes);
  return fail('expected a 2D unsigned 8/16-bit TIFF or PNG');
}
