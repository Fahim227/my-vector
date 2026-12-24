import { expect, it } from "vitest";
import { metadata } from "../page";

it("asks search engines not to index the page", () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});
