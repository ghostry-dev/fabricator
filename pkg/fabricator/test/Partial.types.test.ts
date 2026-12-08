import { initialize, Omitted, type Fabricated } from "@ghostry/fabricator";
import { Meta } from "@ghostry/fabricator/internal";
import type { Equals, Expect } from "@ghostry/harness";

/**
 * Re-maps a shape so the irrelevant `& {}` that `Pretty` adds does not fail
 * `Equals`.
 */
type Flat<$T> = { [$K in keyof $T]: $T[$K] };

const { T } = initialize();

const User = T.object({
  id: T.number.integer,
  first: T.string.whereby({ length: { max: 8 } }),
  last: T.string.whereby({ length: { max: 8 } }),
  nick: T.omittable(T.always("n")),
  note: T.optional(T.always("o")),
}).derive(({ derive }) => ({
  name: derive(T.string)
    .from(["first", "last"])
    .as(({ first, last }) => `${first} ${last}`),
}));

const every = T.partial(User);
const some = T.partial(User, ["last", "name"]);
const rebased = every.rebase({ first: T.always("Ada") });

/**
 * A derived field added after `T.partial` reads the object as it is emitted, so
 * every key that may be left out is optional to it.
 */
every.derive(({ derive }) => ({
  initial: derive(T.string)
    .from(["first", "nick", "note"])
    .as((input) => {
      const narrowed: Expect<
        Equals<
          Flat<typeof input>,
          { first?: string; nick?: "n"; note?: "o" | undefined }
        >
      > = true;
      void narrowed;
      return input.first ?? "";
    }),
  whole: derive(T.string)
    .from(["id", "first", "last", "nick", "note", "name"])
    .as((input) => {
      const whole: Expect<
        Equals<Flat<typeof input>, Flat<Fabricated<typeof every>>>
      > = true;
      void whole;
      return input.name ?? "";
    }),
}));

/** The result's own value type still leaves those keys optional. */
const derived = every.derive(({ derive }) => ({
  initial: derive(T.string)
    .from(["first"])
    .as(({ first }) => first ?? ""),
}));

export type Assertions = [
  Expect<
    Equals<
      Flat<Fabricated<typeof every>>,
      {
        id?: number;
        first?: string;
        last?: string;
        nick?: "n";
        note?: "o" | undefined;
        name?: string;
      }
    >
  >,
  Expect<
    Equals<
      Flat<Fabricated<typeof some>>,
      {
        id: number;
        first: string;
        last?: string;
        nick?: "n";
        note?: "o" | undefined;
        name?: string;
      }
    >
  >,
  /**
   * `first` had one version, the partial one, so `.rebase` replaces it and the
   * key is required again; `name` reads `first`, so it stays partial.
   */
  Expect<Equals<Flat<Fabricated<typeof rebased>>["first"], "Ada">>,
  Expect<Equals<Flat<Fabricated<typeof rebased>>["name"], string | undefined>>,
  Expect<
    Equals<
      Flat<Fabricated<typeof derived>>,
      {
        id?: number;
        first?: string;
        last?: string;
        nick?: "n";
        note?: "o" | undefined;
        name?: string;
        initial: string;
      }
    >
  >,
];

/**
 * A derived field from before `T.partial` still requires its inputs, so they
 * cannot be made optional again; one added after `T.partial` takes them as
 * optional, so they can.
 */
// @ts-expect-error `name` requires `first`.
every.extend(() => ({ first: T.omittable(T.always("Ada")) }));
// @ts-expect-error `name` requires `first`.
every.rebase({ first: T.omittable(T.always("Ada")) });
T.partial(T.object({ first: T.always("Ada") }))
  .derive(({ derive }) => ({
    initial: derive(T.string)
      .from(["first"])
      .as(({ first }) => first?.[0] ?? ""),
  }))
  .extend(() => ({ first: T.omittable(T.always("Ada")) }));

/**
 * Never called: each of these also throws at runtime, and this file still runs
 * under `bun test`.
 */
export function rejected(): void {
  // @ts-expect-error `nope` is not a field of `User`.
  T.partial(User, ["nope"]);

  // @ts-expect-error A partial key takes its wrapped kind's value or `Omitted`.
  every.override({ first: 1 });
  every.override({ first: Omitted, name: "x" });

  const name = every[Meta].definition.name;
  // @ts-expect-error A wrapped derived field is still a derived field.
  T.object({ name });
  // @ts-expect-error A wrapped derived field is still a derived field.
  every.extend(({ base }) => ({ other: base.name }));
}
