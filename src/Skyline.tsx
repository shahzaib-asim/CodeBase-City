// The same skyline every visit.
const random = (i: number, n: number) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** One row of towers with lit windows. */
function row(seed: number, tallest: number, fill: string, lit: boolean) {
  const towers = [];
  for (let x = 0, i = 0; x < 1600; i++) {
    const w = 50 + random(i, seed) * 70;
    const h = tallest * (0.35 + random(i, seed + 1) * 0.65);
    const y = 400 - h;
    towers.push(<rect key={`t${x}`} x={x} y={y} width={w} height={h} fill={fill} stroke="#0d0820" strokeWidth="4" />);
    if (lit) {
      for (let wy = y + 14; wy < 390; wy += 26) {
        for (let wx = x + 10; wx < x + w - 14; wx += 22) {
          const r = random(wx + wy, seed + 2);
          if (r <= 0.72) continue;
          // About one window in three switches on and off, each in its own time.
          const t = random(wx, wy);
          towers.push(
            <rect
              key={`w${wx}-${wy}`} x={wx} y={wy} width="9" height="12" fill={r > 0.93 ? '#ffd23f' : r > 0.84 ? '#ff3d81' : '#27d3e0'}
              className={t > 0.65 ? 'twinkle' : undefined}
              style={t > 0.65 ? { animationDuration: `${2 + random(wy, wx) * 5}s`, animationDelay: `-${t * 9}s` } : undefined}
            />,
          );
        }
      }
    }
    x += w + 4;
  }
  return towers;
}

export default function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {row(3, 380, '#3a2378', false)}
      {row(11, 250, '#170d38', true)}
    </svg>
  );
}
