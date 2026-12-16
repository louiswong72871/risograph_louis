import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { INK_COLORS as mobileInks } from "../../../mobile/src/lib/ink-colors";
import { dimensions, quantities, printSpecs } from "../../../mobile/src/lib/print-quote";
import { INK_COLORS } from "./ink-colors";
import { COPY_QUANTITIES, STANDARD_PAPER_MM, INK_COLOR_COUNTS } from "./order-steps";

it("keeps customer ink IDs, names, swatches and label colours aligned", () => {
  expect(mobileInks).toEqual(INK_COLORS.map(({ id, name, hex, label }) => ({ id, name, hex, label })));
});

it("matches paper measurements, copy quantities and allowed ink counts", () => {
  expect(quantities).toEqual(COPY_QUANTITIES);
  expect(Object.keys(dimensions)).toEqual(Object.keys(STANDARD_PAPER_MM));
  for (const [size, { width, height }] of Object.entries(STANDARD_PAPER_MM)) {
    expect(dimensions[size as keyof typeof dimensions]).toEqual([width, height]);
    for (const count of INK_COLOR_COUNTS) {
      expect(printSpecs("custom", String(width), String(height), count).input)
        .toEqual({ paperSize: size, inkColorCount: count });
    }
  }
  for (const count of [0, 4]) expect(printSpecs("A4", "", "", count).error).toBeTruthy();
});

it.each([...Object.keys(dimensions), "custom"])("matches the bundled %s size diagram", size => {
  const file = "paper-sizes/paper-" + size.toLowerCase() + ".webp";
  const web = readFileSync(new URL("../../public/" + file, import.meta.url));
  const mobile = readFileSync(new URL("../../../mobile/assets/" + file, import.meta.url));
  expect(web.length).toBeGreaterThan(0);
  expect(web.equals(mobile)).toBe(true);
});
