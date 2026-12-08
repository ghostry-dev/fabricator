import { assertNonemptyDiscreteBigint, toBigintBound } from "../../Bound.ts";
import type { Produce } from "../../Random/Types.ts";
import { Kind, Meta } from "../../Types.ts";
import { Schema, type BigintSchema } from "./Schema.ts";
import type { Fabricated, InputWhereby, Whereby } from "./Types.ts";

/**
 * `T.bigint`: a builder, not a Schema, since a bigint has no natural range to
 * draw. Named so a derived field's source or a `T.compute` target written as
 * `T.bigint` prints as this name — see AGENTS.md's "What an editor prints."
 */
type BigintRegistry = {
  /**
   * The builder carries the primitive's `[Kind]` so it can be named directly as
   * a `derive` source or `T.compute` target — each of which takes its schema by
   * kind — without first satisfying a `whereby`.
   */
  [Kind]: "bigint";

  whereby: (whereby: InputWhereby) => BigintSchema<{ whereby: Whereby }>;

  as: (
    produce: Produce<Fabricated>,
  ) => BigintSchema<{ produce: Produce<Fabricated> }>;
};

const registry: BigintRegistry = {
  [Kind]: "bigint",

  whereby: (whereby: InputWhereby): BigintSchema<{ whereby: Whereby }> => {
    return Schema({
      [Kind]: "bigint",
      [Meta]: { whereby: toWhereby("T.bigint.whereby", whereby) },
    });
  },

  as: (
    produce: Produce<Fabricated>,
  ): BigintSchema<{ produce: Produce<Fabricated> }> => {
    return Schema({ [Kind]: "bigint", [Meta]: { produce } });
  },
};

export default registry;

/** `T.unique.bigint`, named for the reason {@link BigintRegistry} is. */
type UniqueBigintRegistry = {
  /** See {@link BigintRegistry}'s `[Kind]`. */
  [Kind]: "bigint";

  /**
   * A bigint the built Fabricator never repeats, drawn from `[min, max]` like
   * `T.bigint.whereby`. The range is yielded as a random permutation at any
   * width, so it produces every value exactly once and the draw after the last
   * throws `UniqueExhaustedError`.
   */
  whereby: (
    whereby: InputWhereby,
  ) => BigintSchema<{ whereby: Whereby; unique: true }>;
};

/**
 * `T.unique.bigint` (and `T.unique.number.integer.big`), assembled into the
 * namespace by `Primitive/unique`. No `as`: a producer replaces the draw, so it
 * would discard the one thing this builder adds.
 */
export const unique: UniqueBigintRegistry = {
  [Kind]: "bigint",

  whereby: (
    whereby: InputWhereby,
  ): BigintSchema<{ whereby: Whereby; unique: true }> =>
    Schema({
      [Kind]: "bigint",
      [Meta]: {
        whereby: toWhereby("T.unique.bigint.whereby", whereby),
        unique: true,
      },
    }),
};

function toWhereby(label: string, input: InputWhereby): Whereby {
  const max = toBigintBound(label, "max", input.max);
  const min =
    input.min === undefined
      ? { value: -max.value, exclusive: false }
      : toBigintBound(label, "min", input.min);
  assertNonemptyDiscreteBigint(label, min, max);
  return { min, max };
}
