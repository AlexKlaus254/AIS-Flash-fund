import { regionInfo, regionLabel } from "@/lib/regions";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";

// Coarse 10° land mask (36 cols × 15 rows, lat 90 → -60). Stylised, not cartographic.
const MASK = [
  "............####....................",
  "..#######..#####......#############.",
  ".#########..###...##.###############",
  "...#########......####.############.",
  "....########......#####.##########..",
  ".....######......#####.###########..",
  "......####.......########.######....",
  ".......###.......#######..####.#....",
  "..........###....#######.....####...",
  "..........#####....#####......####..",
  "...........####....####......#####..",
  "...........###.....###.......#####..",
  "...........##.......#.........###...",
  "...........##...................#..#",
  "...........#........................",
];

const DOTS: { x: number; y: number }[] = [];
MASK.forEach((row, r) =>
  [...row].forEach((c, col) => {
    if (c !== "#") return;
    for (const dx of [2.5, 7.5])
      for (const dy of [2.5, 7.5]) DOTS.push({ x: col * 10 + dx, y: r * 10 + dy });
  }),
);

export function WorldMap({ regions, className }: { regions: string[]; className?: string }) {
  const label = t.project.regionMapLabel(regions.map(regionLabel).join(", "));
  return (
    <figure className={cn("overflow-hidden rounded-2xl border bg-surface p-3", className)}>
      <svg viewBox="0 0 360 150" role="img" aria-label={label} className="h-auto w-full">
        {DOTS.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={1.3} className="fill-muted-foreground/25" />
        ))}
        {regions.map((code) => {
          const r = regionInfo(code);
          const x = r.lng + 180;
          const y = 90 - r.lat;
          return (
            <g key={code}>
              <circle cx={x} cy={y} r={7} className="fill-primary/20" />
              <circle
                cx={x}
                cy={y}
                r={3.2}
                className="fill-primary stroke-background"
                strokeWidth={1.2}
              >
                <title>{regionLabel(code)}</title>
              </circle>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-1.5">
        {regions.map((code) => (
          <span
            key={code}
            className="rounded-full bg-card px-2 py-0.5 text-xs font-medium ring-1 ring-border"
          >
            <span aria-hidden>{regionInfo(code).flag} </span>
            {regionLabel(code)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
