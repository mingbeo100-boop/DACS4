const fs = require('node:fs');
const path = require('node:path');

// Tao file Windows .ico chuan PNG-in-ICO (256x256) tu icon.png
const srcPng = path.resolve(__dirname, '../assets/icon.png');
const outIco = path.resolve(__dirname, '../assets/icon.ico');
const png = fs.readFileSync(srcPng);

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type 1 = ICO
header.writeUInt16LE(1, 4); // count = 1 image

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // width 0 = 256px
entry.writeUInt8(0, 1); // height 0 = 256px
entry.writeUInt8(0, 2); // color count
entry.writeUInt8(0, 3); // reserved
entry.writeUInt16LE(1, 4); // color planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png.length, 8); // size of image data
entry.writeUInt32LE(6 + 16, 12); // offset of image data

fs.writeFileSync(outIco, Buffer.concat([header, entry, png]));
console.log('ICO GENERATED OK:', outIco, png.length, 'bytes');
