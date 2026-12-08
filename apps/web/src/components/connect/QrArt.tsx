const SIZE = 25;

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function buildGrid(): number[][] {
  const random = seededRandom(20261208);
  const grid = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));

  const finder = (offsetX: number, offsetY: number) => {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[offsetY + y]![offsetX + x] = edge || core ? 1 : 0;
      }
    }
  };

  finder(0, 0);
  finder(SIZE - 7, 0);
  finder(0, SIZE - 7);

  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= SIZE - 8 && y < 8) || (x < 8 && y >= SIZE - 8);

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (!inFinder(x, y)) grid[y]![x] = random() < 0.45 ? 1 : 0;
    }
  }
  return grid;
}

const GRID = buildGrid();

/** Gerçek QR değil; ekran düzenini göstermek için üretilen deterministik desen. */
export function QrArt({ dimmed = false }: { dimmed?: boolean }) {
  return (
    <svg
      className={dimmed ? "qart is-dimmed" : "qart"}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Örnek QR kod (gerçek bağlantı kurmaz)"
    >
      <rect width={SIZE} height={SIZE} fill="#ffffff" />
      <g fill="#0f172a">
        {GRID.map((row, y) =>
          row.map((value, x) =>
            value === 1 ? (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
            ) : null,
          ),
        )}
      </g>
    </svg>
  );
}
