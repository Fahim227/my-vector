export const LAYER_ICON: Record<string, string> = {
  "Outer lines": "pentagon",
  Outlines: "crop_square",
  Seams: "line_curve",
  "Fine lines": "reorder",
  Stitching: "more_horiz",
  Fills: "format_color_fill",
  Zippers: "height",
  Buttons: "radio_button_checked",
};

export function layerIcon(name: string): string {
  return LAYER_ICON[name] ?? "layers";
}
