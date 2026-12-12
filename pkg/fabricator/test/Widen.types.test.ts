import { initialize, registry, type Fabricated } from "@ghostry/fabricator";
import { type Fabrication, type Primitive } from "@ghostry/fabricator/internal";
import { expect, test } from "./index.ts";
import type { Equals, Expect } from "@ghostry/harness";

const { T, Fabricator } = initialize({ types: registry });

const letters = T.enum.uniform(["a", "b"]);
const adapter = { key: "test/dummy" as const, convert: () => "ok" };

const toBuilder = T.widen(letters).to(T.string);
const toSchema = T.widen(letters).to(T.string.whereby({ length: 1 }));
const toUnion = T.widen(T.always("a")).to(T.nullable(T.string.as(() => "")));
const fromUnion = T.widen(T.choice.uniform([T.always("a"), T.null])).to(
  T.nullable(T.string.as(() => "")),
);
const integer = T.widen(T.number.integer.whereby({ min: 0, max: 9 })).to(
  T.number,
);
const nested = T.widen(toBuilder).to(T.string);
const built = new Fabricator(toBuilder);
const fromBuilt = T.widen(new Fabricator(letters)).to(T.string);
const adapted = toBuilder.adapt(adapter, () => "ok" as const);
const satisfied = toBuilder.satisfies<string>();

/**
 * The narrower source's type is never what a widen produces: `to` is.
 */
export type Assertions = [
  Expect<Equals<Fabricated<typeof toBuilder>, string>>,
  Expect<Equals<Fabricated<typeof toSchema>, string>>,
  Expect<Equals<Fabricated<typeof toUnion>, string | null>>,
  Expect<Equals<Fabricated<typeof fromUnion>, string | null>>,
  Expect<Equals<Fabricated<typeof integer>, number>>,
  Expect<Equals<Fabricated<typeof nested>, string>>,
  Expect<Equals<Fabricated<typeof fromBuilt>, string>>,
  Expect<Equals<Fabricated<typeof adapted>, string>>,
  Expect<Equals<Fabricated<typeof satisfied>, string>>,
  Expect<Equals<Fabrication<typeof built>, string>>,
  Expect<Equals<Primitive.widen.Fabrication<typeof built>, string>>,
  Expect<Equals<ReturnType<(typeof built)["fabricate"]>, string>>,
  Expect<
    Equals<
      Fabricated<ReturnType<typeof T.object<{ tag: typeof toBuilder }>>>,
      { tag: string }
    >
  >,
];

/**
 * `.to` rejects a `to` the source's values are not all members of. A union
 * source is checked whole, not member by member, so one member that fits does
 * not let the other through.
 */
// @ts-expect-error a number is not a string
T.widen(T.number).to(T.string);
// @ts-expect-error `null` is not a string
T.widen(T.choice.uniform([T.always("a"), T.null])).to(T.string);
// @ts-expect-error narrowing is not widening
T.widen(T.string.whereby({ length: 1 })).to(letters);
// @ts-expect-error the target is checked after widening
toBuilder.satisfies<"a" | "b">();

test("a widen schema carries its kind through .adapt and .satisfies", () => {
  expect(adapted.adapt).toBeTypeOf("function");
  expect(satisfied.satisfies).toBeTypeOf("function");
});
