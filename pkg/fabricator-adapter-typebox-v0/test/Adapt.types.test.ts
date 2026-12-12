import {
  Type,
  type TBoolean,
  type TInteger,
  type TObject,
  type TOptional,
  type TString,
  type TUndefined,
  type TUnion,
} from "@sinclair/typebox";
import { expect, test } from "./index.ts";
import { initialize, registry } from "@ghostry/fabricator";
import { Adaptation, type Adapter } from "@ghostry/fabricator/adapting";
import {
  toTypeBox,
  typebox,
  type ToTypeBox,
} from "@ghostry/fabricator-adapter-typebox-v0";
import type { Equals, Expect } from "@ghostry/harness";

const { T, Fabricator } = initialize({ types: registry });

/**
 * An adapter for a library this repo ships nothing for, standing in for a third
 * party's. `toTypeBox` must carry its entries and ignore them.
 *
 * A whole adapter rather than a bare key because that is now the only way to
 * put an entry on a schema — and it is what makes this a real test of isolation
 * rather than of a cast: `zod`'s adaptations are filed under a key `zod` itself
 * owns, so nothing about them is assignable to, or confusable with,
 * `typebox`'s. Registering it anywhere is neither needed nor possible; an
 * adapter is a value.
 *
 * `convert` returns `string` — a deliberately non-TypeBox external type, so
 * that an adaptation for this adapter is exactly what `ToTypeBox`'s `infer ...
 * extends TSchema` guard has to refuse.
 */
const zod = {
  key: "test/zod",
  convert: (): string => "z.unknown()",
} as const satisfies Adapter<"test/zod", unknown, string>;

/**
 * A hand-written `[Adaptation]` map carrying only the foreign adapter's entry.
 * Built as a type rather than through `.adapt(zod, ...)` so it asserts against
 * the runtime shape directly, independent of what `.adapt` happens to infer.
 */
type CarryingForeignOnly = typeof T.number.integer & {
  readonly [Adaptation]: { "test/zod": (schema: any) => string };
};

/* -------------------------------------------------------------------------- */
/*  An adaptation replaces its kind's own mapping — the whole point: no        */
/*  native kind says "a string that is an email", and `T.date` maps to         */
/*  `Type.Date()`, which is not what a JSON transport wants.                  */
/* -------------------------------------------------------------------------- */

/**
 * Deriving the external schema from the kind's own config is the case
 * `Adapting`'s `meta` exists for — reachable with nothing imported from
 * `@ghostry/fabricator/internal`, which is what keeps a well-known symbol off
 * the path an ordinary caller has to walk.
 */
const email = T.string
  .whereby({ length: { max: 32 } })
  .adapt(typebox, ({ meta }) =>
    Type.String({ format: "email", maxLength: meta.whereby.length.max.value }),
  );
const adaptedString = toTypeBox(email);

const timestamp = T.date.adapt(typebox, () =>
  Type.String({ format: "date-time" }),
);
const adaptedDate = toTypeBox(timestamp);

/** The same schema, built first — the `Constructor.ts` re-attach. */
const builtString = toTypeBox(new Fabricator(email));

/** Chaining must not drop it, at either level. */
const chained = toTypeBox(email.as(() => "someone@example.com"));

/** Nested, where the adapter walks a `toSchema`-normalized entry. */
const inObject = toTypeBox(T.object({ email }));
const inArray = toTypeBox(T.array(email).whereby({ length: 3 }));
const inOmittable = toTypeBox(T.object({ email: T.omittable(email) }));

/** An `object` carries its map through `extend`/`derive`/`override`. */
const record = T.object({ x: T.number.integer }).adapt(typebox, () =>
  Type.Object({ known: Type.String() }),
);
const adaptedObject = toTypeBox(record);
const extended = toTypeBox(record.extend(() => ({ y: T.number.integer })));
const overridden = toTypeBox(record.override({ x: 7 }));

/**
 * Layering: an adaptation that adapts its own argument resolves to whatever it
 * replaced — the previous adaptation here, the kind's ordinary mapping below.
 */
const layered = toTypeBox(
  email.adapt(typebox, ({ schema }) =>
    Type.String({ ...toTypeBox(schema), minLength: 3 }),
  ),
);
const overDefault = toTypeBox(
  T.string
    .whereby({ length: { max: 8 } })
    .adapt(typebox, ({ schema }) => Type.String({ ...toTypeBox(schema) })),
);

/** A `zod`-only adaptation must fall through to the native mapping. */
const zodOnly = T.number.integer.adapt(zod, () => "z.number().int()");
const bothLibraries = zodOnly.adapt(typebox, () => Type.String());
const adaptedForZodOnly = toTypeBox(zodOnly);
const adaptedForBoth = toTypeBox(bothLibraries);
const unadapted = toTypeBox(T.undefinable(T.number.integer));

/* -------------------------------------------------------------------------- */
/*  Passing the adapter itself is what lets `.adapt` check the adaptation      */
/*  against that adapter's own external type, here rather than silently at     */
/*  conversion time. Compile-time only — there is nothing to run.              */
/* -------------------------------------------------------------------------- */

const bounded = T.string.whereby({ length: { max: 4 } });

/** @ts-expect-error - a plain object is not a `TSchema` */
bounded.adapt(typebox, () => ({ type: "string" }));

/** @ts-expect-error - `zod`'s external type is `string`, not a `TSchema` */
T.number.integer.adapt(zod, () => Type.Integer());

/** @ts-expect-error - an adapter is a value; a bare key names nothing */
T.number.integer.adapt("test/zod", () => "z.number()");

/**
 * A derived field ordinarily maps via the `source` it derives its shape from;
 * adapting the field itself is how the two are told apart. Adapted to an
 * integer deliberately, so this diverges from what the `T.string` source would
 * have produced — an adaptation returning `TString` here would assert nothing.
 */
const derived = T.object({
  name: T.string.whereby({ length: { max: 4 } }),
}).derive(({ derive }) => ({
  slug: derive(T.string)
    .from(["name"])
    .as(({ name }) => name.toLowerCase()),
}));
const adaptedDerived = T.object({
  name: T.string.whereby({ length: { max: 4 } }),
}).derive(({ derive }) => ({
  slug: derive(T.string)
    .from(["name"])
    .as(({ name }) => name.toLowerCase())
    .adapt(typebox, () => Type.Integer({ minimum: 1 })),
}));
const inDerived = toTypeBox(derived);
const inAdaptedDerived = toTypeBox(adaptedDerived);

const computed = T.compute(T.string)
  .from([T.always("hello")])
  .as(([value]) => value);
const adaptedComputed = computed.adapt(typebox, () =>
  Type.Integer({ minimum: 1 }),
);
const inComputed = toTypeBox(computed);
const inAdaptedComputed = toTypeBox(adaptedComputed);

/**
 * `to` is reached through the same adaptation lookup as any nested node, so an
 * adapted `to` is honored, and an adaptation on the compute itself still wins.
 */
const adaptedTo = T.string
  .whereby({ length: { max: 5 } })
  .adapt(typebox, () => Type.Integer({ minimum: 1 }));
const computedFromAdaptedTo = T.compute(adaptedTo)
  .from([T.always("hello")])
  .as(([value]) => value);
const adaptedComputedOverAdaptedTo = computedFromAdaptedTo.adapt(typebox, () =>
  Type.Boolean(),
);
const inComputedFromAdaptedTo = toTypeBox(computedFromAdaptedTo);
const inAdaptedComputedOverAdaptedTo = toTypeBox(adaptedComputedOverAdaptedTo);

/** A widen is adapted, and defers to an adapted `to`, the way a compute is. */
const widened = T.widen(T.always("hello")).to(T.string);
const adaptedWidened = widened.adapt(typebox, () =>
  Type.Integer({ minimum: 1 }),
);
const widenedToAdaptedTo = T.widen(T.always("hello")).to(adaptedTo);
const adaptedWidenedOverAdaptedTo = widenedToAdaptedTo.adapt(typebox, () =>
  Type.Boolean(),
);
const inWidened = toTypeBox(widened);
const inAdaptedWidened = toTypeBox(adaptedWidened);
const inWidenedToAdaptedTo = toTypeBox(widenedToAdaptedTo);
const inAdaptedWidenedOverAdaptedTo = toTypeBox(adaptedWidenedOverAdaptedTo);

/**
 * The producer's parameter as a caller actually receives it — read back off a
 * real `.adapt(...)`, so it tracks whatever that method declares rather than
 * restating `Adapting` and asserting against itself.
 */
type AdaptingOf<$Schema extends { adapt: (...args: never) => unknown }> =
  Parameters<$Schema["adapt"]>[1] extends (adapting: infer $Adapting) => unknown
    ? $Adapting
    : never;

export type Assertions = [
  /**
   * `meta` resolves to the kind's own config rather than `unknown` — implicit
   * in `email`'s producer reading `meta.whereby.length.max.value` above (which
   * would not compile otherwise), stated here so a regression to `unknown`
   * fails as an assertion rather than as a property access somewhere
   * unrelated.
   */
  Expect<
    Equals<
      AdaptingOf<typeof email>["meta"] extends { whereby: unknown }
        ? true
        : false,
      true
    >
  >,
  Expect<Equals<typeof adaptedString, TString>>,
  Expect<Equals<typeof adaptedDate, TString>>,
  Expect<Equals<typeof builtString, TString>>,
  Expect<Equals<typeof chained, TString>>,
  Expect<Equals<typeof inObject, TObject<{ readonly email: TString }>>>,
  Expect<Equals<typeof inArray, ReturnType<typeof Type.Array<TString>>>>,
  Expect<
    Equals<typeof inOmittable, TObject<{ readonly email: TOptional<TString> }>>
  >,
  Expect<Equals<typeof adaptedObject, TObject<{ known: TString }>>>,
  Expect<Equals<typeof extended, TObject<{ known: TString }>>>,
  Expect<Equals<typeof overridden, TObject<{ known: TString }>>>,
  Expect<Equals<typeof layered, TString>>,
  Expect<Equals<typeof overDefault, TString>>,
  /**
   * Falls through the adaptation branch, so still precisely `TInteger`. Each of
   * the three covers a different way that has to hold: an entry under another
   * adapter's key only, the same via a hand-written map, and the two adapters'
   * entries coexisting on one schema without either reading the other's.
   */
  Expect<Equals<typeof adaptedForZodOnly, TInteger>>,
  Expect<Equals<ToTypeBox<CarryingForeignOnly>, TInteger>>,
  Expect<Equals<typeof adaptedForBoth, TString>>,
  /**
   * An unadapted schema is untouched by any of this — the guard on the
   * optional-property `infer` hazard `AdaptationsOf` exists to avoid (see
   * `Adapter/Types.ts`). Every assertion in `index.types.test.ts` covers the
   * rest of the kinds the same way.
   */
  Expect<Equals<typeof unadapted, TUnion<[TInteger, TUndefined]>>>,
  Expect<
    Equals<
      typeof inDerived,
      TObject<{ readonly name: TString; readonly slug: TString }>
    >
  >,
  Expect<
    Equals<
      typeof inAdaptedDerived,
      TObject<{ readonly name: TString; readonly slug: TInteger }>
    >
  >,
  Expect<Equals<typeof inComputed, TString>>,
  Expect<Equals<typeof inAdaptedComputed, TInteger>>,
  Expect<Equals<typeof inComputedFromAdaptedTo, TInteger>>,
  Expect<Equals<typeof inAdaptedComputedOverAdaptedTo, TBoolean>>,
  Expect<Equals<typeof inWidened, TString>>,
  Expect<Equals<typeof inAdaptedWidened, TInteger>>,
  Expect<Equals<typeof inWidenedToAdaptedTo, TInteger>>,
  Expect<Equals<typeof inAdaptedWidenedOverAdaptedTo, TBoolean>>,
];

test("an adaptation replaces its kind's own mapping", () => {
  expect(adaptedString.type).toBe("string");
  expect(adaptedString.format).toBe("email");
  expect(adaptedString.maxLength).toBe(32);
  expect(adaptedDate.format).toBe("date-time");
});

test("a built Fabricator carries its schema's adaptation", () => {
  expect(builtString.format).toBe("email");
  expect(new Fabricator(email).fabricate()).toBeString();
});

test("a built Fabricator's own `.schema` round-trips it", () => {
  expect(toTypeBox(new Fabricator(email).schema).format).toBe("email");
  expect(
    toTypeBox(new Fabricator(record).schema).properties.known,
  ).toBeDefined();
});

test("chaining a builder method keeps the adaptation", () => {
  expect(chained.format).toBe("email");
  expect(toTypeBox(email.adapt(zod, () => "z.string()")).format).toBe("email");
});

test("an `object` keeps its adaptation through extend/derive/override", () => {
  expect(adaptedObject.properties.known.type).toBe("string");
  expect(extended.properties.known.type).toBe("string");
  expect(overridden.properties.known.type).toBe("string");
  expect(
    toTypeBox(
      record.derive(({ derive }) => ({
        y: derive(T.number.integer)
          .from(["x"])
          .as(({ x }) => x + 1),
      })),
    ).properties.known.type,
  ).toBe("string");
});

test("a nested adapted field is adapted wherever it sits", () => {
  expect(inObject.properties.email.format).toBe("email");
  expect(inArray.items.format).toBe("email");
  expect(inOmittable.properties.email.format).toBe("email");
  expect(inOmittable.required).toBeUndefined();
});

test("an adapted derived field maps via its adaptation, not its source", () => {
  expect(inDerived.properties.slug.type).toBe("string");
  expect(inAdaptedDerived.properties.slug.type).toBe("integer");
  /** Built first, too — the derived-field branch of `AsFabricator`. */
  expect(toTypeBox(new Fabricator(adaptedDerived)).properties.slug.type).toBe(
    "integer",
  );

  /** And resolving the value is untouched by any of it. */
  const fabricated = new Fabricator(adaptedDerived).fabricate();
  expect(fabricated.slug).toBe(fabricated.name.toLowerCase());
});

test("an adapted compute maps via its adaptation, not its to schema", () => {
  expect(inComputed.type).toBe("string");
  expect(inAdaptedComputed.type).toBe("integer");
  expect(toTypeBox(new Fabricator(adaptedComputed)).type).toBe("integer");
  expect(new Fabricator(adaptedComputed).fabricate()).toBe("hello");
});

test("a widen maps via its adaptation, else via to, honoring an adapted to", () => {
  expect(inWidened.type).toBe("string");
  expect(inAdaptedWidened.type).toBe("integer");
  expect(toTypeBox(new Fabricator(adaptedWidened)).type).toBe("integer");
  expect(inWidenedToAdaptedTo.type).toBe("integer");
  expect(inAdaptedWidenedOverAdaptedTo.type).toBe("boolean");
  expect(new Fabricator(adaptedWidenedOverAdaptedTo).fabricate()).toBe("hello");
});

test("a compute defers to an adapted to, unless the compute itself is adapted", () => {
  expect(inComputedFromAdaptedTo.type).toBe("integer");
  expect(toTypeBox(new Fabricator(computedFromAdaptedTo)).type).toBe("integer");
  expect(inAdaptedComputedOverAdaptedTo.type).toBe("boolean");
  expect(toTypeBox(new Fabricator(adaptedComputedOverAdaptedTo)).type).toBe(
    "boolean",
  );
  expect(new Fabricator(adaptedComputedOverAdaptedTo).fabricate()).toBe(
    "hello",
  );
});

test("a nested adapted `object` field survives `.override(...)`", () => {
  const outer = T.object({ inner: record }).override({ inner: { x: 1 } });
  expect(toTypeBox(outer).properties.inner.properties.known).toBeDefined();
});

test("an adaptation adapting its own argument resolves to what it replaced", () => {
  /** The inner `email` adaptation, plus this one's own `minLength`. */
  expect(layered.format).toBe("email");
  expect(layered.minLength).toBe(3);
  /** Nothing replaced, so the argument maps by kind: a plain string. */
  expect(overDefault.type).toBe("string");
  expect(overDefault.format).toBeUndefined();
});

test("an adaptation replaces only its own adapter's, never another's", () => {
  const readapted = email.adapt(typebox, () => Type.String({ format: "uri" }));
  expect(toTypeBox(readapted).format).toBe("uri");

  /**
   * Each entry filed under the key its own adapter owns — which is what makes
   * the two independent, rather than any agreement about naming.
   */
  const bothMaps = bothLibraries[Adaptation]!;
  expect(Object.keys(bothMaps).sort()).toEqual([typebox.key, zod.key].sort());
  expect(toTypeBox(zodOnly).type).toBe("integer");
});

test("`meta` is the schema's config, needing no well-known symbol", () => {
  /** The `email` adaptation above derives `maxLength` from its own `whereby`. */
  expect(adaptedString.maxLength).toBe(32);
});

test("`meta` is read where the adapter walks, not closed over at `.adapt`", () => {
  const probe = T.object({ x: T.number.integer }).adapt(typebox, ({ meta }) =>
    Type.Object(
      Object.fromEntries(
        Object.keys(meta.definition).map((field) => [field, Type.String()]),
      ),
    ),
  );

  /**
   * A builder method chained _after_ `.adapt(...)` rewrites `[Meta]`, and the
   * adaptation has to see that rewrite — `toSchemaAdaptation` reads `meta` off
   * whichever schema `layer` hands down, rather than closing over the one being
   * adapted at the point `.adapt(...)` was called.
   */
  expect(Object.keys(toTypeBox(probe).properties)).toEqual(["x"]);
  expect(
    Object.keys(
      toTypeBox(probe.extend(() => ({ y: T.number.integer }))).properties,
    ),
  ).toEqual(["x", "y"]);
});

test("`Adaptation` is the public, registry-keyed symbol", () => {
  expect(Symbol.keyFor(Adaptation)).toBe("fabricator:adaptation");
  expect(email[Adaptation]).toBeDefined();
  expect(T.string.whereby({ length: { max: 4 } })[Adaptation]).toBeUndefined();
});

test("an adaptation receives the schema's own kind and meta when nested", () => {
  const seen: Array<unknown> = [];
  const probe = T.number.integer.adapt(typebox, ({ schema, meta }) => {
    seen.push([meta, (schema as { [Adaptation]?: unknown })[Adaptation]]);
    return Type.Integer();
  });

  toTypeBox(T.object({ n: probe }));
  expect(seen).toHaveLength(1);
  expect((seen[0] as Array<any>)[0].integer).toBe(true);
  /** Its own entry is gone — that is what makes `toTypeBox` re-entrant. */
  expect((seen[0] as Array<any>)[1]).toBeUndefined();
});
