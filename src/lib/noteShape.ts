// radii live in inline style (not CSS) so motion can correct them during the expand
export const BIG = 32;
const SMALL = 8;

export function radiiFor(shape: number) {
  return {
    borderTopLeftRadius: shape === 2 ? SMALL : BIG,
    borderTopRightRadius: shape === 4 ? SMALL : BIG,
    borderBottomRightRadius: shape === 3 ? SMALL : BIG,
    borderBottomLeftRadius: shape === 1 ? SMALL : BIG,
  };
}

export function shapeFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % 6;
}
