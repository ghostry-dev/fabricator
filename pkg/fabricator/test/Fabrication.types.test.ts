import { initialize, registry } from "@ghostry/fabricator";
import {
  Children,
  Kind,
  Meta,
  type Fabricated,
  type Fabrication,
  type NaiveFabricator,
  type Primitive,
} from "@ghostry/fabricator/internal";
import { expect, test } from "./index.ts";
import type { Equals, Expect, Extends } from "@ghostry/harness";

/**
 * `Extends` stands in for `Equals` below where a type carries an irrelevant `&
 * {}` (from `Pretty`) that `Equals` would reject.
 */

const { T, Fabricator } = initialize({ types: registry });

/* -------------------------------------------------------------------------- */
/*  One representative Fabricator per primitive. Every `T.<primitive>` access */
/*  (bare, `.whereby(...)`, a factory call) yields a Schema, never something  */
/*  with `.fabricate()` — that only exists once `build()` is called on it.    */
/* -------------------------------------------------------------------------- */

const always = new Fabricator(T.always("hello"));
const array = new Fabricator(
  T.array(T.always("x")).whereby({ length: { max: 2 } }),
);
const tuple = new Fabricator(T.tuple([T.always("x"), T.number]));
const computedSchema = T.compute(T.string)
  .from([T.always("hello"), T.string.as(() => "world")])
  .as((parts) => parts.join(":"));
const computed = new Fabricator(computedSchema);
const widenedSchema = T.widen(T.enum.uniform(["a", "b"])).to(T.string);
const widened = new Fabricator(widenedSchema);
/**
 * All four key shapes a `record` can take. The split its `Fabricated` makes is
 * _open keyspace vs. finite one_, not string vs. symbol — so the mixed `string
 * | symbol` case has to keep both halves, and only the finite case becomes
 * `Partial` (collisions mean a literal key set may not be covered).
 */
/**
 * `opaque` infers straight from its producer's return type, so the value type
 * is as precise as anything hand-written — the whole point of it over the
 * `T.enum.uniform([dummy]).as(...)` trick it replaces.
 */
const opaque = new Fabricator(T.opaque(() => new Map<string, number>()));
const opaqueUsingStream = new Fabricator(
  T.opaque(({ random }) => random.next()),
);
/**
 * `recursive` infers its self-referential value type with no annotation —
 * `test/Recursive.types.test.ts` covers this in depth; this is just the one
 * representative entry every other kind gets here.
 */
const recursiveTree = new Fabricator(
  T.recursive((self) =>
    T.object({
      value: T.number.integer.whereby({ min: 0, max: 9 }),
      children: T.array(self).whereby({ length: { max: 2 } }),
    }),
  ).whereby({ depth: { max: 2 } }),
);
const stringRecord = new Fabricator(
  T.record(T.string.whereby({ length: { max: 4 } }), T.always(1)).whereby({
    size: { max: 2 },
  }),
);
const symbolRecord = new Fabricator(
  T.record(T.symbol, T.always(1)).whereby({ size: { max: 2 } }),
);
const mixedKeyRecord = new Fabricator(
  T.record(
    T.choice.uniform([T.string.whereby({ length: { max: 4 } }), T.symbol]),
    T.always(1),
  ).whereby({ size: { max: 2 } }),
);
const literalKeyRecord = new Fabricator(
  T.record(T.enum.uniform(["a", "b"]), T.always(1)).whereby({
    size: { max: 2 },
  }),
);
const bigint = new Fabricator(T.bigint.whereby({ max: BigInt(32) }));
const boolean = new Fabricator(T.boolean);
const choice = new Fabricator(T.choice.uniform([T.always("x"), T.always(1)]));
const date = new Fabricator(T.date);
const enumFabricator = new Fabricator(T.enum.uniform(["a", "b", "c"]));
/**
 * A `.map()`-built member list is a plain array, not a tuple — accepted, with
 * its element union kept and only its arity lost.
 */
const records = [{ id: 1 }, { id: 2 }, { id: 3 }] as const;
const mappedEnum = new Fabricator(T.enum.uniform(records.map((x) => x.id)));
const mappedWeightedEnum = new Fabricator(
  T.enum.weighted(records.map((x) => [1, x.id] as const)),
);
const mappedChoice = new Fabricator(
  T.choice.uniform(records.map((x) => T.always(x.id))),
);
const number = new Fabricator(T.number);
const object = new Fabricator(T.object({ a: T.always(1) }));
const omittableObject = new Fabricator(
  T.object({ a: T.omittable(T.always("x")), b: T.always(1) }),
);
const optionalObject = new Fabricator(
  T.object({ a: T.optional(T.always("x")), b: T.always(1) }),
);
const partialObject = new Fabricator(
  T.partial(T.object({ a: T.always("x"), b: T.always(1) }), ["a"]),
);
const string = new Fabricator(T.string.whereby({ length: { max: 25 } }));
const bareStringLength = T.string.whereby({ length: 5 });
const distributedStringLength = T.string.whereby({
  length: { max: 5, distribution: { kind: "skew", exponent: 4 } },
});
const distributedArrayLength = T.array(T.always("x")).whereby({
  length: { max: 5, distribution: { kind: "skew", exponent: 4 } },
});
const symbol = new Fabricator(T.symbol);
const undef = new Fabricator(T.undefined);
const undefinable = new Fabricator(T.undefinable(T.always("x")));
const nul = new Fabricator(T.null);
const nullable = new Fabricator(T.nullable(T.always("x")));
const nullish = new Fabricator(T.nullish(T.always("x")));

/**
 * A derived object's Schema, asserted here pre-`build()` via `Fabricated` (a
 * derived field's type is readable straight off the Schema without building
 * it). See the `test("a derived field builds and fabricates ...")` block below
 * for the built/fabricated runtime behavior.
 */
const derivedSchema = T.object({ id: T.always(1) }).derive(({ derive }) => ({
  derived: derive(T.date)
    .from(["id"])
    .as(({ id }) => new Date(id)),
}));

/* -------------------------------------------------------------------------- */
/*  Each primitive's Fabrication must resolve to its fabricated value type.   */
/*  Exported as a tuple so `noUnusedLocals` sees them as used.                */
/* -------------------------------------------------------------------------- */

export type Assertions = [
  Expect<Equals<Fabrication<typeof always>, "hello">>,
  Expect<Extends<Fabrication<typeof array>, "x"[]>>,
  Expect<Equals<Fabrication<typeof tuple>, ["x", number]>>,
  Expect<Equals<Fabrication<typeof computed>, string>>,
  Expect<Equals<Fabrication<typeof widened>, string>>,
  /**
   * `resolve`'s first argument is the positional tuple of `from` values, not a
   * flattened union — the same arity-preserving shape `tuple.Fabricated`
   * already is.
   */
  Expect<
    Equals<
      Parameters<(typeof computedSchema)[typeof Meta]["resolve"]>[0],
      ["hello", string]
    >
  >,
  Expect<Equals<Fabrication<typeof opaque>, Map<string, number>>>,
  Expect<Equals<Fabrication<typeof opaqueUsingStream>, number>>,
  Expect<
    Equals<
      Fabrication<typeof recursiveTree>["children"][number]["value"],
      number
    >
  >,
  /**
   * An open keyspace stays a plain index signature — no `Partial`, since an
   * index signature never guarantees a key is present anyway.
   */
  Expect<Equals<Fabrication<typeof stringRecord>, Record<string, 1>>>,
  Expect<Equals<Fabrication<typeof symbolRecord>, Record<symbol, 1>>>,
  /**
   * The mixed case must keep _both_ halves. Asserting the negative too, because
   * the failure mode here is a silent collapse to `Record<string, 1>` (what
   * hardcoding `string` in the open branch would have produced).
   */
  Expect<
    Equals<Fabrication<typeof mixedKeyRecord>, Record<string | symbol, 1>>
  >,
  Expect<
    Equals<Equals<Fabrication<typeof mixedKeyRecord>, Record<string, 1>>, false>
  >,
  /**
   * A finite key set becomes `Partial`: the size is drawn and colliding keys
   * collapse, so neither member is guaranteed to appear.
   */
  Expect<Equals<Fabrication<typeof literalKeyRecord>, { a?: 1; b?: 1 }>>,
  Expect<Equals<Fabrication<typeof bigint>, bigint>>,
  Expect<Equals<Fabrication<typeof boolean>, boolean>>,
  Expect<Equals<Fabrication<typeof choice>, "x" | 1>>,
  Expect<Equals<Fabrication<typeof date>, Date>>,
  Expect<Equals<Fabrication<typeof enumFabricator>, "a" | "b" | "c">>,
  Expect<Equals<Fabrication<typeof mappedEnum>, 1 | 2 | 3>>,
  Expect<Equals<Fabrication<typeof mappedWeightedEnum>, 1 | 2 | 3>>,
  Expect<Equals<Fabrication<typeof mappedChoice>, 1 | 2 | 3>>,
  Expect<Equals<Fabrication<typeof number>, number>>,
  /** `Pretty` intersects `& {}`, so compare by mutual assignability. */
  Expect<Extends<Fabrication<typeof object>, { a: 1 }>>,
  Expect<Extends<{ a: 1 }, Fabrication<typeof object>>>,
  /**
   * `T.omittable`'s wrapped key must be a real `?:`, not `a: "x" | undefined`.
   */
  Expect<Extends<Fabrication<typeof omittableObject>, { a?: "x"; b: 1 }>>,
  Expect<Extends<{ a?: "x"; b: 1 }, Fabrication<typeof omittableObject>>>,
  /** `T.partial`'s key is a real `?:` too, the value type unchanged. */
  Expect<Extends<Fabrication<typeof partialObject>, { a?: "x"; b: 1 }>>,
  Expect<Extends<{ a?: "x"; b: 1 }, Fabrication<typeof partialObject>>>,
  /** `T.optional` combines both: a real `?:` _and_ `| undefined`. */
  Expect<
    Extends<Fabrication<typeof optionalObject>, { a?: "x" | undefined; b: 1 }>
  >,
  Expect<
    Extends<{ a?: "x" | undefined; b: 1 }, Fabrication<typeof optionalObject>>
  >,
  Expect<Equals<Fabrication<typeof string>, string>>,
  Expect<Equals<Fabricated<typeof bareStringLength>, string>>,
  Expect<Equals<Fabricated<typeof distributedStringLength>, string>>,
  Expect<Equals<Fabricated<typeof distributedArrayLength>, "x"[]>>,
  Expect<Equals<Fabrication<typeof symbol>, symbol>>,
  Expect<Equals<Fabrication<typeof undef>, undefined>>,
  Expect<Equals<Fabrication<typeof undefinable>, "x" | undefined>>,
  Expect<Equals<Fabrication<typeof nul>, null>>,
  Expect<Equals<Fabrication<typeof nullable>, "x" | null>>,
  Expect<Equals<Fabrication<typeof nullish>, "x" | null | undefined>>,
  /** A derived field resolves to its source's type, not `unknown`. */
  Expect<Extends<Fabricated<typeof derivedSchema>, { id: 1; derived: Date }>>,
  Expect<Extends<{ id: 1; derived: Date }, Fabricated<typeof derivedSchema>>>,
];

/* -------------------------------------------------------------------------- */
/*  A built Fabricator stands anywhere a Schema does (`toSchema` strips it     */
/*  back to `[Kind]`/`[Meta]`), and it carries no `[Produces]` — its value   */
/*  type is on `fabricate`. `Fabricated` has to read that, or every composite   */
/*  wrapping a built Fabricator silently degrades to `unknown` while the      */
/*  same composite over `built.schema` stays precise.                        */
/* -------------------------------------------------------------------------- */

const element = new Fabricator(T.object({ a: T.always("x"), b: T.always(1) }));
type Element = { a: "x"; b: 1 };

const arrayOfBuilt = new Fabricator(
  T.array(element).whereby({ length: { max: 2 } }),
);
const arrayOfBuiltSchema = new Fabricator(
  T.array(element.schema).whereby({ length: { max: 2 } }),
);
const objectOfBuilt = new Fabricator(T.object({ f: element }));
const tupleOfBuilt = new Fabricator(T.tuple([element, T.always("y")]));
const recordOfBuilt = new Fabricator(
  T.record(new Fabricator(T.enum.uniform(["k"])), element).whereby({
    size: { max: 1 },
  }),
);
const choiceOfBuilt = new Fabricator(
  T.choice.uniform([element, T.always("y")]),
);
const nullableBuilt = new Fabricator(T.nullable(element));
const computedFromBuilt = new Fabricator(
  T.compute(T.string)
    .from([element])
    .as(([e]) => e.a),
);

export type NestedFabricatorAssertions = [
  /** The Fabricator and its `.schema` must resolve identically. */
  Expect<
    Equals<
      Fabrication<typeof arrayOfBuilt>,
      Fabrication<typeof arrayOfBuiltSchema>
    >
  >,
  Expect<Extends<Fabrication<typeof arrayOfBuilt>, Element[]>>,
  Expect<Extends<Element[], Fabrication<typeof arrayOfBuilt>>>,
  Expect<Extends<Fabrication<typeof objectOfBuilt>, { f: Element }>>,
  Expect<Extends<{ f: Element }, Fabrication<typeof objectOfBuilt>>>,
  Expect<Extends<Fabrication<typeof tupleOfBuilt>, [Element, "y"]>>,
  Expect<Extends<[Element, "y"], Fabrication<typeof tupleOfBuilt>>>,
  Expect<Extends<Fabrication<typeof recordOfBuilt>, { k?: Element }>>,
  Expect<Extends<{ k?: Element }, Fabrication<typeof recordOfBuilt>>>,
  Expect<Extends<Fabrication<typeof choiceOfBuilt>, Element | "y">>,
  Expect<Extends<Element | "y", Fabrication<typeof choiceOfBuilt>>>,
  Expect<Extends<Fabrication<typeof nullableBuilt>, Element | null>>,
  Expect<Extends<Element | null, Fabrication<typeof nullableBuilt>>>,
  Expect<Equals<Fabrication<typeof computedFromBuilt>, string>>,
  /** Read directly, not only through a composite. */
  Expect<Extends<Fabricated<typeof element>, Element>>,
  Expect<Extends<Element, Fabricated<typeof element>>>,
  /**
   * The public reader and the internal one agree on a built Fabricator — what
   * lets `.` export `Fabricated` alone.
   */
  Expect<
    Equals<Fabricated<typeof arrayOfBuilt>, Fabrication<typeof arrayOfBuilt>>
  >,
];

/* -------------------------------------------------------------------------- */
/*  object/array/tuple/always additionally expose their own, kind-local       */
/*  `Fabrication<$Fabricator>` (distinct from the shared one above) — kept    */
/*  around as forward-looking public type-helpers even though nothing in      */
/*  the library consumes them yet, so they're asserted here directly.         */
/* -------------------------------------------------------------------------- */

export type LocalFabricationAssertions = [
  Expect<Equals<Primitive.always.Fabrication<typeof always>, "hello">>,
  Expect<Extends<Primitive.array.Fabrication<typeof array>, "x"[]>>,
  Expect<Equals<Primitive.tuple.Fabrication<typeof tuple>, ["x", number]>>,
  Expect<Equals<Primitive.compute.Fabrication<typeof computed>, string>>,
  Expect<Equals<Primitive.widen.Fabrication<typeof widened>, string>>,
  Expect<Extends<Primitive.object.Fabrication<typeof object>, { a: 1 }>>,
  Expect<Extends<{ a: 1 }, Primitive.object.Fabrication<typeof object>>>,
];

/**
 * Regression guard: a concretely-parameterized
 * `Primitive.object.Fabricator<$Schema>` (e.g. `typeof object` above) must
 * still structurally satisfy the bare, unparameterized
 * `Primitive.object.Fabricator` — the same `$Fabricator extends Fabricator`
 * constraint every kind-local `Fabrication` helper relies on.
 * `Schema.derive`/`.extend`/`.from` all use `$Definition` contravariantly, so
 * adding a field whose type depends on `$Definition` (like `.schema` or
 * `.from`) risks silently breaking this — see `object/Core.ts`'s `Fabricator`
 * doc comment for the `{ [Meta]: Meta<any> }` default that keeps it working.
 */
export type FromDoesNotBreakBareFabricatorAssertions = [
  Expect<Extends<typeof object, Primitive.object.ObjectFabricator>>,
];

/* -------------------------------------------------------------------------- */
/*  The core invariant this architecture rests on: a Schema — bare, or fully  */
/*  configured via `.whereby(...)` — never has `.fabricate()` until it is     */
/*  explicitly passed to `build()`. `object`/`array`/`.extend()`/`.derive()`  */
/*  never produce one either, only ever more Schema.                          */
/* -------------------------------------------------------------------------- */

export type BareNamespaceIsNotYetBuilt = Expect<
  Equals<typeof T.bigint extends NaiveFabricator<any> ? true : false, false>
>;

export type ConfiguredSchemaIsNotYetBuilt = Expect<
  Equals<
    ReturnType<typeof T.bigint.whereby> extends NaiveFabricator<any>
      ? true
      : false,
    false
  >
>;

test("primitive Fabrication resolutions typecheck", () => {
  /**
   * The assertions above are compile-time; this keeps the suite non-empty and
   * sanity-checks that a resolved fabricator actually produces a value.
   */
  expect(typeof bigint.fabricate()).toBe("bigint");
  expect(["x", 1]).toContain(choice.fabricate());
  expect(["a", "b", "c"]).toContain(enumFabricator.fabricate());
  expect([1, 2, 3]).toContain(mappedEnum.fabricate());
  expect([1, 2, 3]).toContain(mappedWeightedEnum.fabricate());
  expect([1, 2, 3]).toContain(mappedChoice.fabricate());
  expect(undef.fabricate()).toBeUndefined();
  expect([undefined, "x"]).toContain(undefinable.fabricate());
  expect(nul.fabricate()).toBeNull();
  expect([null, "x"]).toContain(nullable.fabricate());
  expect([null, undefined, "x"]).toContain(nullish.fabricate());
});

test("a derived field builds and fabricates against its siblings", () => {
  const built = new Fabricator(derivedSchema);
  const fabricated = built.fabricate();

  expect(fabricated.id).toBe(1);
  expect(fabricated.derived).toBeInstanceOf(Date);
  expect(fabricated.derived.getTime()).toBe(new Date(fabricated.id).getTime());
});

test("every composite kind's built Fabricator carries [Children]; recursive's carries none", () => {
  expect(array[Children]).toBeDefined();
  expect(tuple[Children]).toHaveLength(2);
  expect(computed[Children]).toHaveLength(2);
  expect(choice[Children]).toHaveLength(2);
  expect(object[Children]).toBeDefined();
  expect(stringRecord[Children]).toHaveProperty("key");
  expect(stringRecord[Children]).toHaveProperty("value");
  expect(nullable[Children]).toBeDefined();
  expect(nullish[Children]).toBeDefined();
  expect(undefinable[Children]).toBeDefined();

  const omittableField = (omittableObject as any)[Children].a;
  expect(omittableField[Kind]).toBe("object.omittable");
  expect(omittableField[Children]).toBeDefined();

  const optionalField = (optionalObject as any)[Children].a;
  expect(optionalField[Kind]).toBe("object.optional");
  expect(optionalField[Children]).toBeDefined();

  const partialField = (partialObject as any)[Children].a;
  expect(partialField[Kind]).toBe("object.partial");
  expect(partialField[Children]).toBeDefined();

  /**
   * `recursive` dispatches lazily during `fabricate()`, so it has no build-time
   * children to expose.
   */
  expect((recursiveTree as any)[Children]).toBeUndefined();
});

test("a built Fabricator nested in a composite fabricates like its .schema would", () => {
  for (const item of arrayOfBuilt.fabricate()) {
    expect(item).toEqual({ a: "x", b: 1 });
  }
  expect(objectOfBuilt.fabricate()).toEqual({ f: { a: "x", b: 1 } });
  expect(tupleOfBuilt.fabricate()).toEqual([{ a: "x", b: 1 }, "y"]);
  expect([{ a: "x", b: 1 }, "y"]).toContainEqual(choiceOfBuilt.fabricate());
  expect([{ a: "x", b: 1 }, null]).toContainEqual(nullableBuilt.fabricate());
  expect(computedFromBuilt.fabricate()).toBe("x");
});

test("a derived field's source with no buildable recipe (e.g. bare T.string) still builds, since its value never comes from the source", () => {
  const schema = T.object({ id: T.always(1) }).derive(({ derive }) => ({
    sku: derive(T.string)
      .from(["id"])
      .as(({ id }) => `SKU-${id}`),
  }));

  const fabricated = new Fabricator(schema).fabricate();

  expect(fabricated.sku).toBe("SKU-1");
});

/* -------------------------------------------------------------------------- */
/*  `T.unique.*` builds ordinary Schemas of their own kind, so their value     */
/*  types are that kind's; `.by(...)` sees the element type.                   */
/* -------------------------------------------------------------------------- */

const uniqueEnum = new Fabricator(T.unique.enum.uniform(["a", "b"]));
const uniqueWeighted = new Fabricator(
  T.unique.enum.weighted([
    [2, "a"],
    [1, 3],
  ]),
);
const uniqueNumber = new Fabricator(T.unique.number.whereby({ min: 0 }));
const uniqueInteger = new Fabricator(T.unique.number.integer);
const uniqueBigint = new Fabricator(
  T.unique.bigint.whereby({ max: BigInt(9) }),
);
const uniqueArrayBuilder = T.unique.array(
  T.object({ email: T.always("e"), age: T.number }),
);
type ByParameter = Parameters<Parameters<typeof uniqueArrayBuilder.by>[0]>[0];
const uniqueArray = new Fabricator(
  uniqueArrayBuilder.by((user) => user.email).whereby({ length: 2 }),
);
const uniqueRecord = new Fabricator(
  T.unique.record(T.enum.uniform(["a", "b"]), T.number).whereby({ size: 2 }),
);

export type UniqueAssertions = [
  Expect<Equals<Fabrication<typeof uniqueEnum>, "a" | "b">>,
  Expect<Equals<Fabrication<typeof uniqueWeighted>, "a" | 3>>,
  Expect<Equals<Fabrication<typeof uniqueNumber>, number>>,
  Expect<Equals<Fabrication<typeof uniqueInteger>, number>>,
  Expect<Equals<Fabrication<typeof uniqueBigint>, bigint>>,
  Expect<Equals<ByParameter, { email: "e"; age: number }>>,
  Expect<
    Equals<Fabrication<typeof uniqueArray>, Array<{ email: "e"; age: number }>>
  >,
  Expect<
    Equals<Fabrication<typeof uniqueRecord>, Partial<Record<"a" | "b", number>>>
  >,
];

test("unique builders type-check", () => {
  expect(uniqueEnum).toBeDefined();
});
