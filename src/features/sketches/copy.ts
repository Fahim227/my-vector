import type { SketchStyle } from "@/lib/api/types";

/** WEB-SPEC: "Technical detail: rib, topstitching and seams" -> title before the colon, description after. */
export const STYLE_COPY: Record<
  SketchStyle,
  { title: string; description: string }
> = {
  technical: {
    title: "Technical detail",
    description: "Rib, topstitching and seams",
  },
  clean: {
    title: "Clean outline",
    description: "Silhouette and construction lines",
  },
  bold: { title: "Bold presentation", description: "Heavier outline" },
};

export const GARMENT_COPY: Record<string, string> = {
  auto: "Auto-detect",
  polo: "Polo",
  t_shirt: "T-shirt",
  shirt: "Shirt",
  trousers: "Trousers",
  jacket: "Jacket",
};

export function styleTitle(style: string): string {
  return STYLE_COPY[style as SketchStyle]?.title ?? style;
}

export function garmentTitle(garment: string): string {
  return GARMENT_COPY[garment] ?? garment;
}
