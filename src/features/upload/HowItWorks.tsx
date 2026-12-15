import { CatIcon } from "@/ui";
import type { DeclaredKind } from "@/lib/api/types";

const PHOTO = [
  [
    "photo_camera",
    "var(--brand)",
    "1. Upload a photo",
    "A photo or mock-up of one garment, front and back.",
  ],
  [
    "checkroom",
    "var(--amber)",
    "2. Pick a flat sketch",
    "AI draws technical, clean and bold styles.",
  ],
  [
    "polyline",
    "var(--navy)",
    "3. Get the vector",
    "Layered SVG, plus PDF, EPS, PNG and ZIP.",
  ],
] as const;

const FLAT = [
  [
    "checkroom",
    "var(--amber)",
    "1. Upload your flat sketch",
    "A 2D technical flat, front and back. JPG or PNG.",
  ],
  [
    "polyline",
    "var(--navy)",
    "2. Get the vector",
    "Outer lines, seams, stitching, zippers and buttons on their own layers.",
  ],
] as const;

export function HowItWorks({ mode }: { mode: DeclaredKind }) {
  const steps = mode === "photo" ? PHOTO : FLAT;
  return (
    <>
      <h2
        className="how-title"
        style={{ font: "600 16px/22px var(--font-sans)", margin: 0 }}
      >
        How it works
      </h2>
      {steps.map(([icon, color, title, text]) => (
        <div
          key={title}
          style={{ display: "flex", gap: 10, alignItems: "center" }}
        >
          <CatIcon icon={icon} color={color} />
          <div style={{ display: "grid", gap: 2 }}>
            <span style={{ font: "600 13px/18px var(--font-sans)" }}>
              {title}
            </span>
            <span className="small muted">{text}</span>
          </div>
        </div>
      ))}
      <p className="small muted" style={{ margin: 0 }}>
        Files are deleted after 24 hours. No account needed.
      </p>
    </>
  );
}
