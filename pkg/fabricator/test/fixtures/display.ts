/**
 * Schemas whose editor hover text `Display.test.ts` pins. Every hover target is
 * an `export const` or `export type` named in that test; each is kept small,
 * since quick info truncates a long type with `...`.
 *
 * @module
 */

import { initialize, type Fabricated } from "@ghostry/fabricator";

const { T, Fabricator, persister } = initialize();

export const Name = T.string.whereby({ length: 10 });
export const Age = T.number.integer.whereby({ min: 0, max: 120 });
export const Score = T.number;
export const Flag = T.boolean;
export const Joined = T.date.past;

export const Contact = T.object({
  name: Name,
  email: T.optional(T.string.whereby({ length: 5 })),
  tags: T.array(T.enum.uniform(["a", "b"] as const)).whereby({ length: 3 }),
});

export const built = new Fabricator(Contact);

export const Wrappers = T.object({
  nullable: T.nullable(T.number),
  nullish: T.nullish(T.boolean),
  undefinable: T.undefinable(T.number),
  omittable: T.omittable(T.number),
  optional: T.optional(T.number),
});
export type WrappersValue = Fabricated<typeof Wrappers>;

export const Collections = T.object({
  list: T.array(T.number).whereby({ length: 2 }),
  ids: T.unique.array(T.number.integer).whereby({ length: 2 }),
  pair: T.tuple([T.number, T.boolean]),
  map: T.record(T.string.whereby({ length: 3 }), T.number).whereby({
    size: { max: 3 },
  }),
  nested: T.object({
    inner: T.array(T.nullable(T.number)).whereby({ length: 2 }),
  }),
});
export type CollectionsValue = Fabricated<typeof Collections>;

export const Leaves = T.object({
  constant: T.always("x" as const),
  big: T.bigint.whereby({ min: 0n, max: 10n }),
  choice: T.choice.uniform([T.number, T.boolean]),
  computed: T.compute(T.number)
    .from([T.number, T.number])
    .as(([a, b]) => a + b),
  empty: T.null,
  missing: T.undefined,
  key: T.symbol,
  opaque: T.opaque(() => new Map<string, number>()),
  when: T.date.future,
  widened: T.widen(T.enum.uniform(["a", "b"])).to(T.string),
});
export type LeavesValue = Fabricated<typeof Leaves>;

export const Widened = T.widen(T.number.integer).to(T.number);
export type WidenedValue = Fabricated<typeof Widened>;

/** Fields in an order no string literal elsewhere in the program shares. */
export const Ordered = T.object({
  zeta: T.number,
  alpha: T.omittable(T.number),
  mu: T.string.whereby({ length: 1 }),
});
export const Derived = Ordered.derive(({ derive }) => ({
  zeta: derive(T.number)
    .from(["zeta", "alpha", "mu"])
    .as(({ zeta }) => zeta + 1),
  beta: derive(T.string)
    .from(["mu"])
    .as(({ mu }) => mu),
}));
export type DerivedValue = Fabricated<typeof Derived>;
export const Extended = Ordered.extend(() => ({ gamma: T.boolean }));
export type ExtendedValue = Fabricated<typeof Extended>;
export const Picked = T.pick(Ordered, ["mu", "zeta"]);
export type PickedValue = Fabricated<typeof Picked>;
export const Omitted = T.omit(Ordered, ["zeta"]);
export type OmittedValue = Fabricated<typeof Omitted>;
export const Partial = T.partial(Ordered, ["mu"]);
export type PartialValue = Fabricated<typeof Partial>;

export const Tree = T.recursive((self) =>
  T.object({ value: T.number, children: T.array(self).whereby({ length: 2 }) }),
).whereby({ depth: { max: 3 } });
export type TreeValue = Fabricated<typeof Tree>;

type Transaction = { insert: (row: unknown) => Promise<{ key: string }> };
const Saved = T.object({ name: Name, nick: T.omittable(T.number) });
export const createSaved = persister(Saved, async (saved) => saved.name);
export const createSavedIn = persister(Saved, (saved, tx: Transaction) =>
  tx.insert(saved),
);
export const createMany = persister(
  T.array(Saved).whereby({ length: 2 }),
  async (rows) => rows.length,
);
