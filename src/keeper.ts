const TAU = Math.PI * 2;

/**
 * Draws Flurry the snowman standing on (0, 0), about 105 units tall.
 * Clothes arrive with levels: see RANKS in meta.ts.
 */
export function drawKeeper(c: CanvasRenderingContext2D, level: number, time: number, worried: boolean): void {
  const ball = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  const line = (color: string, width: number, points: readonly (readonly [number, number])[]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  const wave = Math.sin(time * 5) * (worried ? 9 : 5);
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (level >= 15) {
    c.fillStyle = '#d22f5a';
    c.beginPath();
    c.moveTo(-14, -62);
    c.quadraticCurveTo(-52 + wave * 0.5, -30, -44 + wave, -2);
    c.lineTo(44 + wave, -2);
    c.quadraticCurveTo(52 + wave * 0.5, -30, 14, -62);
    c.fill();
  }
  if (level >= 7) {
    line('#8a5a2e', 5, [[42, 0], [42, -84]]);
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.moveTo(35, -80);
    c.lineTo(49, -80);
    c.lineTo(56, -108);
    c.lineTo(28, -108);
    c.fill();
    line('#d22f5a', 4, [[34, -84], [50, -84]]);
  }

  // Arms, then the body over them.
  line('#6b4226', 5, [[-22, -42], [-44, -58 - wave]]);
  line('#6b4226', 5, [[22, -42], level >= 7 ? [41, -46] : [44, -58 + wave]]);
  ball(0, -24, 30, '#d3e6f2');
  ball(-2, -26, 27, '#ffffff');
  ball(0, -66, 22, '#d3e6f2');
  ball(-1.5, -67.5, 19.5, '#ffffff');
  for (const y of [-34, -22]) ball(0, y, 3, '#33283c');

  if (level >= 2) {
    const scarf = level >= 20 ? '#ffc31f' : '#e23b54';
    line(scarf, 9, [[-15, -50], [0, -46], [15, -50]]);
    line(scarf, 8, [[11, -48], [17, -30 + wave * 0.4]]);
  }

  // Face.
  const blink = time % 3.7 < 0.12;
  for (const x of [-8, 8]) {
    if (blink) line('#33283c', 3, [[x - 3, -70], [x + 3, -70]]);
    else ball(x, -70, 3.4, '#33283c');
  }
  c.fillStyle = '#ff8a2f';
  c.beginPath();
  c.moveTo(-2, -67);
  c.lineTo(19, -62);
  c.lineTo(-2, -60);
  c.fill();
  c.strokeStyle = '#33283c';
  c.lineWidth = 3;
  c.beginPath();
  if (worried) c.arc(-1, -50, 6, Math.PI * 1.15, Math.PI * 1.85);
  else c.arc(-1, -60, 8, Math.PI * 0.2, Math.PI * 0.8);
  c.stroke();

  if (level >= 20) {
    c.fillStyle = '#ffc31f';
    c.beginPath();
    c.moveTo(-17, -82);
    for (const [x, y] of [[-20, -104], [-9, -93], [0, -108], [9, -93], [20, -104], [17, -82]] as const) c.lineTo(x, y);
    c.fill();
    ball(0, -89, 3, '#d22f5a');
  } else if (level >= 10) {
    c.fillStyle = '#33283c';
    c.fillRect(-14, -110, 28, 28);
    c.fillStyle = '#e23b54';
    c.fillRect(-14, -90, 28, 6);
    line('#33283c', 6, [[-22, -82], [22, -82]]);
  } else if (level >= 4) {
    c.fillStyle = '#2f86a6';
    c.beginPath();
    c.arc(0, -80, 18, Math.PI, 0);
    c.fill();
    line('#ffffff', 7, [[-17, -80], [17, -80]]);
    ball(0, -100, 6, '#ffffff');
  }
  c.restore();
}
