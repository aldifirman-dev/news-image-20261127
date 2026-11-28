// make.fun "Sum up 27 November's world news in one image" — news-image-20261127
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('./entry.png', import.meta.url));
const outputDirectory = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const outputPath = join(outputDirectory, 'entry.png');
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const image = await readFile(sourcePath);
if (image.length < 8 || !image.subarray(0, 8).equals(pngSignature)) {
  throw new Error('Source image does not start with the PNG signature');
}
if (image.length > 1048576) {
  throw new Error('Source PNG exceeds 1048576 bytes');
}
if (image.length < 33 || image.readUInt32BE(8) !== 13 || image.toString('ascii', 12, 16) !== 'IHDR') {
  throw new Error('Source PNG has an invalid IHDR chunk');
}
if (image.readUInt32BE(29) !== crc32(image.subarray(12, 29))) {
  throw new Error('Source PNG has an invalid IHDR CRC');
}

const width = image.readUInt32BE(16);
const height = image.readUInt32BE(20);
if (width === 0 || height === 0 || width > 1024 || height > 1024) {
  throw new Error(`Source PNG dimensions ${width}x${height} exceed 1024x1024`);
}

// Ensure the image ends with an intact, zero-length IEND chunk.
const iendOffset = image.length - 12;
if (
  iendOffset < 8
  || image.readUInt32BE(iendOffset) !== 0
  || image.toString('ascii', iendOffset + 4, iendOffset + 8) !== 'IEND'
  || image.readUInt32BE(iendOffset + 8) !== crc32(image.subarray(iendOffset + 4, iendOffset + 8))
) {
  throw new Error('Source PNG does not end with a valid IEND chunk');
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, image);

const writtenImage = await readFile(outputPath);
const sourceHash = sha256(image);
if (sha256(writtenImage) !== sourceHash) {
  throw new Error('Output PNG sha256 does not match the source file');
}
