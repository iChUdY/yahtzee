/** Procedural offscreen sprites for the machined aluminium tray + red felt + 5-well rack and blue fluted cup. 1:1 port of TvCraft.kt. */
import { argb, drawText, fillRounded, linearGrad, strokeRounded, vGrad } from './ink';

export function wellY(i: number): number {
  return 101 + i * 66;
}

export function buildTraySprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1068;
  c.height = 856;
  const g = c.getContext('2d')!;
  g.scale(1.5, 1.5);
  g.translate(26, 17);

  for (let i = 0; i <= 10; i++) {
    const d = i * 2.1;
    fillRounded(g, 8 - d * 0.65, 48 - d, 533 + d * 1.6, 485 + d * 2, 94, argb(0x15150c0f));
    fillRounded(g, 421, 100 - d, 212 + d, 354 + d * 2, 28, argb(0x1216070a));
  }

  // Brass foot and red rack behind the upper aluminium lip.
  fillRounded(
    g, 410, 62, 223, 400, 25,
    linearGrad(g, 461, 60, 620, 456, 0xff2b211a, 0xff907458, 0xff65442e, 0xffba976b)
  );
  fillRounded(
    g, 452, 64, 171, 352, 13,
    linearGrad(g, 514, 66, 625, 413, 0xffb4b5af, 0xff4f4f4f, 0xffebece7)
  );
  fillRounded(
    g, 469, 69, 145, 339, 9,
    linearGrad(g, 520, 50, 606, 410, 0xff340c10, 0xffac1519, 0xffdf4637)
  );

  for (let i = 0; i < 5; i++) {
    const sy = wellY(i) - 28;
    fillRounded(g, 549, sy + 3, 58, 58, 7, argb(0xfffc6651));
    fillRounded(g, 549, sy, 58, 58, 7, vGrad(g, sy, 62, 0xff2b0608, 0xff530b0f, 0xff8c1413));
    strokeRounded(g, 550, sy, 55, 55, 7, 0xff730c10, 2);
  }

  fillRounded(
    g, 4, 30, 530, 488, 85,
    linearGrad(g, 4, 425, 540, 446, 0xff22180f, 0xff664727, 0xff775635, 0xff916a40, 0xff3b281d, 0xffb69565)
  );
  strokeRounded(g, 0, 1, 530, 476, 81, 0xff241e21, 4);
  fillRounded(
    g, 0, 0, 530, 476, 81,
    linearGrad(g, 46, 477, 212, -64, 0xff524542, 0xff968a80, 0xffa8a49e, 0xff776b65, 0xff4a413d)
  );
  fillRounded(
    g, 0, 0, 530, 470, 81,
    linearGrad(g, 21, 4, 502, 448, 0xff929497, 0xffc9c9c6, 0xff6d6d6c, 0xffe5e5df, 0xff94918f)
  );
  strokeRounded(g, 2, 2, 526, 466, 80, 0xffd8d6cd, 2);
  fillRounded(
    g, 15, 16, 500, 439, 67,
    vGrad(g, 18, 432, 0xff1e2226, 0xff51504e, 0xff817f7c, 0xffdbd7cd)
  );

  for (let i = 0; i <= 7; i++) {
    const dx = i * 3.4;
    const radius = 66 - dx;
    strokeRounded(g, 16 + dx, 17 + dx, 498 - 2 * dx, 438 - 2 * dx, radius, 0x660f0e14, 1.65);
    strokeRounded(g, 17 + dx, 19 + dx, 496 - 2 * dx, 435 - 2 * dx, radius, 0x47ffffff, 0.9);
  }

  fillRounded(
    g, 40, 40, 450, 392, 42,
    vGrad(g, 40, 392, 0xff0f0e0c, 0xff292321, 0xff554e47, 0xff21140e)
  );

  const felt = g.createRadialGradient(274, 271, 0, 274, 271, 306);
  felt.addColorStop(0, argb(0xffba3020));
  felt.addColorStop(0.51, argb(0xff9e2016));
  felt.addColorStop(0.76, argb(0xff6f110d));
  felt.addColorStop(0.91, argb(0xff330b09));
  felt.addColorStop(1, argb(0xff120806));
  fillRounded(g, 43, 54, 444, 375, 37, felt);
  fillRounded(
    g, 44, 55, 442, 373, 37,
    vGrad(g, 55, 374, 0xb9070508, 0x16050000, 0x01000000, 0x01250000, 0x28060000)
  );

  // Directional yarn and irregular thread highlights.
  let bits = 48732 | 0;
  g.lineWidth = 0.58;
  g.lineCap = 'round';
  const lightCol = argb(0x16ffbc86);
  const darkCol = argb(0x200d0211);
  for (let i = 0; i < 10500; i++) {
    bits = (Math.imul(bits, 1664525) + 1013904223) | 0;
    const x = 47 + ((bits >>> 16) * (432 / 65536));
    bits = (Math.imul(bits, 1664525) + 1013904223) | 0;
    const y = 66 + ((bits >>> 16) * (351 / 65536));
    if ((x < 65 || x > 461) && (y < 86 || y > 401)) continue;
    g.strokeStyle = (bits & 1024) === 0 ? lightCol : darkCol;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 1, y - 1.6);
    g.stroke();
  }

  g.save();
  g.translate(259, 251);
  g.rotate((-8 * Math.PI) / 180);
  drawText(g, 'Yahtzee', 0, 16, 88, 0x37ff8365, 423, 0);
  g.restore();

  return c;
}

export function buildCupSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 366;
  c.height = 598;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  g.translate(92, 52);

  const bodyPath = () => {
    g.beginPath();
    g.moveTo(-70, 0);
    g.bezierCurveTo(-71, 61, -57, 146, -53, 197);
    g.bezierCurveTo(-48, 229, 49, 228, 54, 198);
    g.bezierCurveTo(60, 141, 71, 73, 70, 0);
    g.closePath();
  };

  bodyPath();
  g.fillStyle = linearGrad(g, -70, 4, 70, 4, 0xff081e47, 0xff1e4f92, 0xff507eaa, 0xff1f568d, 0xff113663, 0xff07152f);
  g.fill();
  g.strokeStyle = argb(0xff061928);
  g.lineWidth = 1.6;
  g.stroke();

  g.save();
  bodyPath();
  g.clip();
  g.lineCap = 'round';
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.239;
    const x = 65 * Math.sin(a);
    const front = Math.cos(a);
    g.strokeStyle = argb(0x6008173c);
    g.lineWidth = 3.8;
    g.beginPath();
    g.moveTo(x, 11 + front * 15);
    g.lineTo(x * 0.78, 197 + front * 8);
    g.stroke();
    g.strokeStyle = argb(0x3388c7ee);
    g.lineWidth = 1.35;
    g.beginPath();
    g.moveTo(x + 2.6, 12 + front * 15);
    g.lineTo(x * 0.78 + 2.1, 197 + front * 8);
    g.stroke();
  }
  g.restore();

  const fillOval = (l: number, t: number, r: number, b: number, style: string | CanvasGradient) => {
    g.beginPath();
    g.ellipse((l + r) * 0.5, (t + b) * 0.5, (r - l) * 0.5, (b - t) * 0.5, 0, 0, Math.PI * 2);
    g.fillStyle = style;
    g.fill();
  };
  const strokeArc = (
    l: number, t: number, r: number, b: number,
    startDeg: number, sweepDeg: number, color: number, w: number
  ) => {
    g.beginPath();
    g.ellipse(
      (l + r) * 0.5, (t + b) * 0.5, (r - l) * 0.5, (b - t) * 0.5, 0,
      (startDeg * Math.PI) / 180, ((startDeg + sweepDeg) * Math.PI) / 180
    );
    g.strokeStyle = argb(color);
    g.lineWidth = w;
    g.lineCap = 'round';
    g.stroke();
  };

  fillOval(-72, -40, 72, 40, argb(0xff091728));
  fillOval(-70, -39, 70, 36, linearGrad(g, -55, -28, 55, 31, 0xff375572, 0xffb5d9ea, 0xff648ba5, 0xffabcbdc, 0xff24445d));
  fillOval(-64, -33, 64, 29, vGrad(g, -33, 65, 0xff365472, 0xff1f344f, 0xff0a1426, 0xff050c19));
  strokeArc(-61, -32, 61, 27, 196, 126, 0x676e95b1, 2.2);
  strokeArc(-67, -34, 67, 33, 19, 142, 0xff97b4c7, 3.4);
  strokeArc(-68, -38, 68, 36, 204, 80, 0xd4ddf2fa, 1.6);

  return c;
}
