import { initialize } from "@ghostry/fabricator";
import { expect, test } from "./index.ts";
import type { Equals, Expect } from "@ghostry/harness";

/**
 * Compile-time assertions that `fabricate(schema)` is typed exactly as `new
 * Fabricator(schema).fabricate()` is, for the kinds whose value type is easiest
 * to lose: an object, ones that may produce `undefined` (checked under both
 * `exactOptionalPropertyTypes` settings, see `tsconfig.inexact.json`), a
 * compute, and a recursive tree.
 */

const { T, Fabricator, fabricate } = initialize({ salt: "fabricate-types" });

const Obj = T.object({
  a: T.number,
  b: T.omittable(T.boolean),
  c: T.optional(T.enum.uniform(["x", "y"])),
});
const Undefinable = T.undefinable(T.number);
const Computed = T.compute(T.number)
  .from([T.number, T.number])
  .as(([a, b]) => a + b);
const Tree = T.recursive((self) =>
  T.object({
    value: T.number,
    children: T.array(self).whereby({ length: { max: 2 } }),
  }),
).whereby({ depth: { max: 2 } });

const obj = fabricate(Obj);
const undefinable = fabricate(Undefinable);
const undefinedValue = fabricate(T.undefined);
const computed = fabricate(Computed);
const tree = fabricate(Tree);

type Built<$Schema> = $Schema extends { fabricate: () => infer $T }
  ? $T
  : never;

export type Assertions = [
  Expect<Equals<typeof obj, Built<typeof builtObj>>>,
  Expect<Equals<typeof undefinable, Built<typeof builtUndefinable>>>,
  Expect<Equals<typeof undefinable, number | undefined>>,
  Expect<Equals<typeof undefinedValue, undefined>>,
  Expect<Equals<typeof computed, Built<typeof builtComputed>>>,
  Expect<Equals<typeof computed, number>>,
  Expect<Equals<typeof tree, Built<typeof builtTree>>>,
];

const builtObj = new Fabricator(Obj);
const builtUndefinable = new Fabricator(Undefinable);
const builtComputed = new Fabricator(Computed);
const builtTree = new Fabricator(Tree);

test("compiles", () => {
  expect(true).toBe(true);
});
