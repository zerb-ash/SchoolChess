// Colour data for the whole site. Applied as CSS variables so every component re-skins at once.
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const ramp = (prefix: string, steps: number[], hexes: string[]) => Object.fromEntries(steps.map((s, i) => [`--${prefix}${s}`, rgb(hexes[i])]));

const SURFACE_STEPS = [950, 900, 850, 800, 700, 600];
export const SURFACES: Record<string, { label: string; hex: string[] }> = {
  ink: { label: 'Ink', hex: ['#0b0a0a', '#141111', '#1c1818', '#2a2323', '#3d3333', '#5a4b4b'] },
  midnight: { label: 'Midnight', hex: ['#0e1118', '#151a23', '#1b212d', '#272f3f', '#374155', '#4f5b73'] },
  black: { label: 'Pure black', hex: ['#000000', '#0c0c0c', '#141414', '#222222', '#343434', '#4c4c4c'] },
  walnut: { label: 'Walnut', hex: ['#15100d', '#1f1814', '#281f19', '#372b22', '#4a3a2e', '#645040'] },
};

const ACCENT_STEPS = [100, 200, 300, 400, 500, 600, 700];
export const ACCENTS: Record<string, { label: string; hex: string[] }> = {
  red: { label: 'Signal red', hex: ['#ffe9e7', '#ffc9c5', '#ff9d97', '#ff6a63', '#f2343a', '#d31f27', '#a0151c'] },
  gold: { label: 'Trophy gold', hex: ['#faf0d2', '#f3e0a6', '#ead078', '#dfbb4f', '#c9a236', '#a8852a', '#7f641f'] },
  blue: { label: 'Tournament blue', hex: ['#e0eefa', '#bcdaf3', '#90c1ea', '#66a7de', '#458bc8', '#3571a6', '#29567f'] },
  violet: { label: 'Violet', hex: ['#eee8fb', '#dacdf6', '#c1acee', '#a98be3', '#9070cf', '#755aab', '#594483'] },
};

export const BOARDS: Record<string, { label: string; light: string; dark: string }> = {
  fight: { label: 'Fight night', light: '#efe4d0', dark: '#a4383c' },
  walnut: { label: 'Walnut', light: '#ead9b6', dark: '#9c6b45' },
  maple: { label: 'Maple', light: '#f0d9b5', dark: '#b58863' },
  blue: { label: 'Blue', light: '#dee3e6', dark: '#7192a8' },
  slate: { label: 'Slate', light: '#d9dcd6', dark: '#6b7280' },
  coral: { label: 'Coral', light: '#f3e3d7', dark: '#b8705c' },
  grape: { label: 'Grape', light: '#e8e0ef', dark: '#8668a6' },
  newsprint: { label: 'Newsprint', light: '#eeeeea', dark: '#a3a39b' },
};

export const HIGHLIGHTS: Record<string, { label: string; hex: string }> = {
  yellow: { label: 'Yellow', hex: '#f6e84d' }, blue: { label: 'Blue', hex: '#4fb4f0' },
  orange: { label: 'Orange', hex: '#f59b38' },
};

export const surfaceVars = (id: string) => ramp('s', SURFACE_STEPS, (SURFACES[id] ?? SURFACES.ink).hex);
export const accentVars = (id: string) => ramp('a', ACCENT_STEPS, (ACCENTS[id] ?? ACCENTS.red).hex);
export const highlightRgb = (id: string) => rgb((HIGHLIGHTS[id] ?? HIGHLIGHTS.yellow).hex);
