const fs = require('fs');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
(async () => {
  const paths = process.argv.slice(2);
  for (const p of paths) {
    const img = await loadImage(p);
    const c = createCanvas(img.width, img.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data;
    const W = img.width, H = img.height;
    let minX = W, maxX = 0, minY = H, maxY = 0, count = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // white text: all channels > 235
      if (d[i] > 235 && d[i+1] > 235 && d[i+2] > 235) {
        count++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    console.log(p, img.width + 'x' + img.height, 'white bbox', minX, minY, maxX, maxY, 'w', maxX-minX+1, 'h', maxY-minY+1, 'count', count);
  }
})();
