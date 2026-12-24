// The picture that Export makes: the face, the number right next to it, the areas below. White light on black, nothing else.
import { light, clamp } from './fx.js';
const W = 1080, H = 1350, Z = 1.5, M = 88, FONT = '"Segoe UI Variable Display","SF Pro Display",-apple-system,"Segoe UI",system-ui,sans-serif';

// The part of the close-up that shows the whole head, in the wanted shape (width divided by height).
export function portrait({ c, mid, wide }, shape) {
  const w = Math.min(wide*1.95, c.width, c.height*shape), h = w/shape; return [clamp(mid[0]-w/2, 0, c.width-w), clamp(mid[1]-h*.53, 0, c.height-h), w, h];
}
export function drawCard(pic, score, rows) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W*Z; c.height = H*Z; g.scale(Z, Z); g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  // The face
  const w = 420, h = 504, x = M, y = M, R = 44, box = () => { g.beginPath(); g.moveTo(x+R, y); g.arcTo(x+w, y, x+w, y+h, R); g.arcTo(x+w, y+h, x, y+h, R); g.arcTo(x, y+h, x, y, R); g.arcTo(x, y, x+w, y, R); g.closePath(); };
  light(g, x+w/2, y+h/2, 620, .42); g.save(); g.shadowColor = 'rgba(255,255,255,.55)'; g.shadowBlur = 70*Z; g.fillStyle = '#000'; box(); g.fill(); g.restore();
  g.save(); box(); g.clip(); g.drawImage(pic.c, ...portrait(pic, w/h), x, y, w, h); g.restore(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5; box(); g.stroke();
  // The number
  const X = (x+w+W-M)/2+10, n = score.toFixed(1), room = W-M-x-w-40; let s = 268; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.letterSpacing = '-8px'; g.font = `600 ${s}px ${FONT}`; s *= Math.min(1, room/g.measureText(n).width); g.font = `600 ${s}px ${FONT}`;
  const base = y+h/2+s*.24; light(g, X, base-s*.34, 330, .3); g.fillStyle = '#fff'; g.save(); g.shadowColor = 'rgba(255,255,255,.65)'; for (const b of [90, 26]) { g.shadowBlur = b*Z; g.fillText(n, X-4, base); } g.restore();
  g.letterSpacing = '0px'; g.font = `400 32px ${FONT}`; g.fillStyle = '#a3a3a3'; g.fillText('out of 10', X, base+66);
  // The areas
  const top = y+h+114, step = (H-M-14-top)/Math.max(1, rows.length-1);
  rows.forEach((r, i) => {
    const Y = top+i*step, l = (W-2*M)*clamp(r.score/10); g.textAlign = 'left'; g.font = `400 33px ${FONT}`; g.fillStyle = '#fff'; g.fillText(r.name, M, Y-20); g.textAlign = 'right'; g.font = `600 35px ${FONT}`; g.fillText(r.score.toFixed(1), W-M, Y-20);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(M, Y, W-2*M, 2); g.save(); g.shadowColor = '#fff'; g.shadowBlur = 16*Z; g.fillStyle = '#fff'; g.fillRect(M, Y-.5, l, 3); g.restore(); light(g, M+l, Y+1, 26); g.beginPath(); g.arc(M+l, Y+1, 5.5, 0, 7); g.fill();
  });
  return c;
}
