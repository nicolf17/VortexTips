/** The two colours ESPN publishes for a team, without "#". */
export interface TeamColors {
  color?: string | null;
  altColor?: string | null;
}

const NEUTRAL = '#64748b';
type Rgb = [number, number, number];

const parse = (hex?: string | null): Rgb | null =>
  hex && /^[0-9a-f]{6}$/i.test(hex) ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb : null;
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const isVivid = (c: Rgb) => Math.max(...c) - Math.min(...c) > 60;
const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Lightened until it can be seen on the dark background. */
const readable = (c: Rgb): Rgb => {
  let out = c;
  while (luminance(out) < 0.13) out = out.map((v) => v + (255 - v) * 0.12) as Rgb;
  return out;
};

/** Vivid colours first: black and white say little about a team. */
const optionsOf = (team: TeamColors): Rgb[] =>
  [parse(team.color), parse(team.altColor)]
    .filter((c): c is Rgb => c !== null)
    .sort((a, b) => Number(isVivid(b)) - Number(isVivid(a)))
    .map(readable);

/** A colour for each team; the visitor changes to its second one when both look alike. */
export function pairColors(home: TeamColors, away: TeamColors): [string, string] {
  const h = optionsOf(home)[0];
  const options = optionsOf(away);
  const a = options.find((c) => !h || distance(c, h) > 90) || options[0];
  return [h ? toHex(h) : NEUTRAL, a ? toHex(a) : NEUTRAL];
}
