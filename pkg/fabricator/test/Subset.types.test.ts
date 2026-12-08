import { initialize, type Fabricated } from "@ghostry/fabricator";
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
  nickname: T.omittable(T.string.whereby({ length: { max: 8 } })),
}).derive(({ derive }) => ({
  name: derive(T.string)
    .from(["first", "nickname"])
    .as((input) => {
      const narrowed: Expect<
        Equals<Flat<typeof input>, { first: string; nickname?: string }>
      > = true;
      void narrowed;
      // @ts-expect-error `last` is not among the `.from` dependencies.
      input.last;
      return input.first;
    }),
}));

const picked = T.pick(User, ["id", "name"]);
const omitted = T.omit(User, ["first", "nickname"]);

export type Assertions = [
  Expect<Equals<Flat<Fabricated<typeof picked>>, { id: number; name: string }>>,
  Expect<
    Equals<
      Flat<Fabricated<typeof omitted>>,
      { id: number; last: string; name: string }
    >
  >,
];

/**
 * Never called: each of these also throws at runtime, and this file still runs
 * under `bun test`.
 */
export function rejected(): void {
  // @ts-expect-error `nope` is not a field of `User`.
  T.pick(User, ["nope"]);
  // @ts-expect-error `nope` is not a field of `User`.
  T.omit(User, ["nope"]);

  T.object({ a: T.always(1) }).derive(({ derive }) => ({
    // @ts-expect-error `nope` is not a field of the derive stage's base.
    b: derive(T.number).from(["nope"]),
  }));
}
