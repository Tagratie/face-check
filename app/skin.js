// Pixel measures. Everything is relative (one patch of your skin against another),
// so skin tone itself never affects a result.
function lab(r, g, b) {
  const f = v => { v /= 255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4; };
  r = f(r); g = f(g); b = f(b);
  const t = v => v > .008856 ? Math.cbrt(v) : 7.787*v + 16/116;
  const x = t((.4124*r+.3576*g+.1805*b)/.95047), y = t(.2126*r+.7152*g+.0722*b), z = t((.0193*r+.1192*g+.9505*b)/1.08883);
  return [116*y-16, 500*(x-y), 200*(y-z)];
}
export function skin(ctx, lm, w, h) {
  const W = Math.hypot((lm[234].x-lm[454].x)*w, (lm[234].y-lm[454].y)*h);
  const patch = (i, rad) => {
    const r = Math.max(2, Math.round(W*rad)), cx = Math.round(lm[i].x*w), cy = Math.round(lm[i].y*h);
    const x0 = Math.max(0, cx-r), y0 = Math.max(0, cy-r), n = Math.min(w-x0, 2*r+1), m = Math.min(h-y0, 2*r+1);
    if (n < 2 || m < 2) return [0,0,0];
    const d = ctx.getImageData(x0, y0, n, m).data, s = [0,0,0];
    for (let k = 0; k < d.length; k += 4) lab(d[k], d[k+1], d[k+2]).forEach((v, j) => s[j] += v);
    return s.map(v => v/(d.length/4));
  };
  const uL = patch(230,.025), uR = patch(450,.025), cL = patch(50,.045), cR = patch(280,.045), fh = patch(151,.045);
  return { underEye: ((cL[0]-uL[0])+(cR[0]-uR[0]))/2, redness: (cL[1]+cR[1])/2 - fh[1],
           lightGap: Math.abs(cL[0]-cR[0]), light: (cL[0]+cR[0])/2 };
}
