import { initialize, Omitted, type Fabricated } from "@ghostry/fabricator";
import { Meta } from "@ghostry/fabricator/internal";

/**
 * Compile-time assertions, in the same `Equal`/`Expect` form as
 * `Fabrication.types.test.ts`. `Flat` re-maps a shape so the irrelevant `& {}`
 * that `Pretty` adds does not fail the strict `Equal`.
 */
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Expect<_ extends true> = true;
type Flat<$T> = { [$K in keyof $T]: $T[$K] };

const { T } = initialize();

const User = T.object({
  id: T.number.integer,
  first: T.string.whereby({ length: { max: 8 } }),
  last: T.string.whereby({ length: { max: 8 } }),
  nick: T.omittable(T.always("n")),
  note: T.optional(T.always("o")),
}).refine(({ compute }) => ({
  name: compute(T.string)
    .from(["first", "last"])
    .as(({ fabricated }) => `${fabricated.first} ${fabricated.last}`),
}));

const every = T.partial(User);
const some = T.partial(User, ["last", "name"]);
const rebased = every.rebase({ first: T.always("Ada") });

/**
 * A computed field added after `T.partial` reads the object as it is emitted,
 * so every key that may be left out is optional to it.
 */
every.refine(({ compute }) => ({
  initial: compute(T.string)
    .from(["first", "nick", "note"])
    .as(({ fabricated }) => {
      const narrowed: Expect<
        Equal<
          Flat<typeof fabricated>,
          { first?: string; nick?: "n"; note?: "o" | undefined }
        >
      > = true;
      void narrowed;
      return fabricated.first ?? "";
    }),
  whole: compute(T.string).as(({ fabricated }) => {
    const whole: Expect<
      Equal<Flat<typeof fabricated>, Flat<Fabricated<typeof every>>>
    > = true;
    void whole;
    return fabricated.name ?? "";
  }),
}));

/** The result's own value type still leaves those keys optional. */
const refined = every.refine(({ compute }) => ({
  initial: compute(T.string)
    .from(["first"])
    .as(({ fabricated }) => fabricated.first ?? ""),
}));

export type Assertions = [
  Expect<
    Equal<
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
    Equal<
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
  Expect<Equal<Flat<Fabricated<typeof rebased>>["first"], "Ada">>,
  Expect<Equal<Flat<Fabricated<typeof rebased>>["name"], string | undefined>>,
  Expect<
    Equal<
      Flat<Fabricated<typeof refined>>,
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
 * A compute field from before `T.partial` still requires its inputs, so they
 * cannot be made optional again; one added after `T.partial` takes them as
 * optional, so they can.
 */
// @ts-expect-error `name` requires `first`.
every.extend(() => ({ first: T.omittable(T.always("Ada")) }));
// @ts-expect-error `name` requires `first`.
every.rebase({ first: T.omittable(T.always("Ada")) });
T.partial(T.object({ first: T.always("Ada") }))
  .refine(({ compute }) => ({
    initial: compute(T.string)
      .from(["first"])
      .as(({ fabricated }) => fabricated.first?.[0] ?? ""),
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
  // @ts-expect-error A wrapped compute field is still a compute field.
  T.object({ name });
  // @ts-expect-error A wrapped compute field is still a compute field.
  every.extend(({ base }) => ({ other: base.name }));
}
