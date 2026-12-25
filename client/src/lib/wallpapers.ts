// Wallpapers are drawn from code and tinted with the active theme, so there are
// no image files to host. `rain` is animated on a canvas by <Wallpaper />.

type Palette = { base: string; accent: string; mode: "dark" | "light" };
type Draw = (palette: Palette) => string;

const W = 1920;
const H = 1080;

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mix(from: string, to: string, amount: number) {
  return `#${[1, 3, 5]
    .map(at => {
      const a = parseInt(from.slice(at, at + 2), 16);
      const b = parseInt(to.slice(at, at + 2), 16);
      return Math.round(a + (b - a) * amount)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

const facet: Draw = ({ base, accent }) => {
  const next = random(11);
  const columns = 13;
  const rows = 8;
  const points = Array.from({ length: rows + 1 }, (_, y) =>
    Array.from({ length: columns + 1 }, (_, x) => [
      ((x + (next() - 0.5) * 0.8) / columns) * (W + 240) - 120,
      ((y + (next() - 0.5) * 0.8) / rows) * (H + 240) - 120,
    ])
  );
  let out = "";
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const [a, b, c, d] = [
        points[y][x],
        points[y][x + 1],
        points[y + 1][x + 1],
        points[y + 1][x],
      ];
      const triangles =
        next() > 0.5
          ? [
              [a, b, c],
              [a, c, d],
            ]
          : [
              [a, b, d],
              [b, c, d],
            ];
      for (const triangle of triangles) {
        const cx = (triangle[0][0] + triangle[1][0] + triangle[2][0]) / 3;
        const cy = (triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3;
        // Light falls along a diagonal band from the upper right.
        const band = Math.abs(cx / W + (cy / H) * 0.75 - 1.05);
        const light = Math.max(0, 0.62 - band * 0.85) * (0.55 + next() * 0.6);
        const fill = mix(base, accent, 0.05 + light);
        out += `<path d="M${triangle.map(point => point.map(Math.round).join(" ")).join("L")}Z" fill="${fill}" stroke="${fill}"/>`;
      }
    }
  }
  return out;
};

const ridge: Draw = ({ base, accent }) => {
  const next = random(5);
  let out = "";
  for (let layer = 0; layer < 6; layer += 1) {
    const top = 380 + layer * 115;
    let path = `M0 ${H}`;
    for (let x = 0; x <= W; x += 64) {
      const peak = Math.sin(x / (210 + layer * 40) + layer * 1.9) * 70;
      path += `L${x} ${Math.round(top + peak - next() * 95)}`;
    }
    out += `<path d="${path}L${W} ${H}Z" fill="${mix(accent, base, 0.38 + layer * 0.12)}"/>`;
  }
  return out;
};

const contour: Draw = ({ base, accent }) => {
  let out = "";
  for (let ring = 1; ring < 24; ring += 1) {
    let path = "";
    for (let step = 0; step <= 90; step += 1) {
      const angle = (step / 90) * Math.PI * 2;
      const wobble =
        Math.sin(angle * 3 + ring * 0.16) * 0.16 +
        Math.sin(angle * 5 - ring * 0.1) * 0.07;
      const radius = ring * 56 * (1 + wobble);
      path += `${step ? "L" : "M"}${Math.round(1330 + Math.cos(angle) * radius)} ${Math.round(430 + Math.sin(angle) * radius * 0.8)}`;
    }
    const strong = ring % 4 === 0;
    out += `<path d="${path}Z" fill="none" stroke="${mix(base, accent, strong ? 0.6 : 0.3)}" stroke-width="${strong ? 2 : 1.2}"/>`;
  }
  return out;
};

const hex: Draw = ({ base, accent }) => {
  const next = random(23);
  const size = 56;
  let out = "";
  for (let row = 0; row * size * 1.5 < H + size * 2; row += 1) {
    for (let column = 0; column * size * 1.732 < W + size * 2; column += 1) {
      const cx = (column + (row % 2) / 2) * size * 1.732;
      const cy = row * size * 1.5;
      const roll = next();
      const near = Math.max(0, 1 - Math.hypot(cx - 1450, cy - 300) / 1300);
      const corners = Array.from({ length: 6 }, (_, index) => {
        const angle = (Math.PI / 3) * index + Math.PI / 6;
        return `${(cx + Math.cos(angle) * (size - 3)).toFixed(1)} ${(cy + Math.sin(angle) * (size - 3)).toFixed(1)}`;
      });
      out += `<path d="M${corners.join("L")}Z" fill="${roll < near * 0.4 ? mix(base, accent, 0.15 + near * roll * 1.4) : "none"}" stroke="${mix(base, accent, 0.08 + near * 0.26)}"/>`;
    }
  }
  return out;
};

const circuit: Draw = ({ base, accent }) => {
  const next = random(41);
  const grid = 40;
  let out = "";
  for (let trace = 0; trace < 88; trace += 1) {
    let x = Math.round((next() * W) / grid) * grid;
    let y = Math.round((next() * H) / grid) * grid;
    let path = `M${x} ${y}`;
    const colour = mix(base, accent, 0.18 + next() * 0.42);
    out += `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${colour}" stroke-width="2"/>`;
    for (let leg = 0; leg < 4; leg += 1) {
      const length = Math.ceil(next() * 5) * grid;
      const turn = next();
      if (turn < 0.4) x += length;
      else if (turn < 0.7) y += length;
      else {
        x += length;
        y += next() > 0.5 ? length : -length;
      }
      path += `L${x} ${y}`;
    }
    out += `<path d="${path}" fill="none" stroke="${colour}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="5" fill="${colour}"/>`;
  }
  return out;
};

const constellation: Draw = ({ base, accent, mode }) => {
  const next = random(77);
  const stars = Array.from({ length: 120 }, () => ({
    x: next() * W,
    y: next() * H,
    r: 1 + next() * 3,
  }));
  let lines = "";
  stars.forEach((star, index) => {
    for (const other of stars.slice(index + 1)) {
      const distance = Math.hypot(star.x - other.x, star.y - other.y);
      if (distance < 165) {
        lines += `<path d="M${star.x.toFixed()} ${star.y.toFixed()}L${other.x.toFixed()} ${other.y.toFixed()}" stroke="${mix(base, accent, 0.5 - distance / 420)}"/>`;
      }
    }
  });
  const point = mix(accent, mode === "dark" ? "#ffffff" : "#000000", 0.35);
  return (
    lines +
    stars
      .map(
        star =>
          `<circle cx="${star.x.toFixed()}" cy="${star.y.toFixed()}" r="${star.r.toFixed(1)}" fill="${point}"/>`
      )
      .join("")
  );
};

export const wallpapers = {
  facet: { label: "Facet", draw: facet },
  ridge: { label: "Ridgeline", draw: ridge },
  contour: { label: "Contour", draw: contour },
  hex: { label: "Hex grid", draw: hex },
  circuit: { label: "Circuit", draw: circuit },
  constellation: { label: "Constellation", draw: constellation },
  rain: { label: "Digital rain", draw: () => "" },
  plain: { label: "Solid colour", draw: () => "" },
} satisfies Record<string, { label: string; draw: Draw }>;

export type WallpaperId = keyof typeof wallpapers;

const cache = new Map<string, string>();

export function wallpaperImage(id: WallpaperId, palette: Palette) {
  const key = `${id}${palette.base}${palette.accent}${palette.mode}`;
  let image = cache.get(key);
  if (!image) {
    const body = wallpapers[id].draw(palette);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${palette.base}"/>${body}</svg>`;
    image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    if (cache.size > 40) cache.clear();
    cache.set(key, image);
  }
  return image;
}
