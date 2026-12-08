import { toLengthRange } from "../../Bound.ts";
import type { Produce } from "../../Random/Types.ts";
import { Kind, Meta } from "../../Types.ts";
import { toRedraws } from "../../Unique/Strategy.ts";
import { Schema, type StringSchema } from "./Schema.ts";
import type {
  Fabricated,
  InputUniqueWhereby,
  InputWhereby,
  Whereby,
} from "./Types.ts";

/**
 * `T.string`: a builder, not a Schema, since a string has no natural length to
 * draw. Named so a derived field's source or a `T.compute` target written as
 * `T.string` prints as this name — see AGENTS.md's "What an editor prints."
 */
type StringRegistry = {
  /**
   * The builder carries the primitive's `[Kind]` so it can be named directly as
   * a `derive` source or `T.compute` target — each of which takes its schema by
   * kind — without first satisfying a `whereby`.
   */
  [Kind]: "string";

  /**
   * Derive a custom string type: a `string` Schema whose production is
   * `produce`. Chain `.admits({ format })` (or `pattern`) to tell adapters what
   * the strings are.
   */
  as: (
    produce: Produce<Fabricated>,
  ) => StringSchema<{ produce: Produce<Fabricated> }>;

  /**
   * A string of `length` UTF-16 code units. `length` is a bare `N` (exactly N)
   * or `{ min?, max, distribution? }`. `min` defaults to inclusive 0. Exclusive
   * ends use a Bound object. A bare `N` is stored as min = max = N inclusive
   * and carries no distribution. Without `distribution`, the length is drawn
   * uniformly across the inclusive interval; `distribution` shapes that draw
   * the same way it does for `T.number.integer`.
   *
   * Pass `composition` to control which characters appear and in what
   * proportion; without one, characters span all Unicode scalar values (the
   * codespace minus surrogates, so always well-formed UTF-16). The result's
   * `.length` equals the chosen length exactly. When the composition cannot
   * fill the final code units — e.g. only astral, two-unit characters remain
   * for a one-unit gap — the gap is topped up with a well-formed BMP character
   * outside the requested `composition`, inserted at a random character
   * boundary.
   */
  whereby: (whereby: InputWhereby) => StringSchema<{ whereby: Whereby }>;
};

const registry: StringRegistry = {
  [Kind]: "string",

  as: (
    produce: Produce<Fabricated>,
  ): StringSchema<{ produce: Produce<Fabricated> }> => {
    return Schema({ [Kind]: "string", [Meta]: { produce } });
  },

  whereby: (whereby: InputWhereby): StringSchema<{ whereby: Whereby }> => {
    return Schema({
      [Kind]: "string",
      [Meta]: { whereby: toWhereby("T.string.whereby", whereby) },
    });
  },
};

export default registry;

/** `T.unique.string`, named for the reason {@link StringRegistry} is. */
type UniqueStringRegistry = {
  /** See {@link StringRegistry}'s `[Kind]`. */
  [Kind]: "string";

  /**
   * A string the built Fabricator never repeats, drawn like `T.string.whereby`.
   * Each draw is redrawn while it matches one already produced, up to `redraws`
   * times in a row. The strings a length and composition can spell are counted
   * exactly (`Capacity.ts`'s `toStringDomain`), so the draw after the last one
   * throws `UniqueExhaustedError` rather than spending the cap. A `custom`
   * length distribution can leave lengths unreachable that the count assumes
   * reachable; those last strings surface as `UniqueRedrawsError`.
   */
  whereby: (
    whereby: InputUniqueWhereby,
  ) => StringSchema<{ whereby: Whereby; unique: true }>;
};

/**
 * `T.unique.string`, assembled into the namespace by `Primitive/unique`. No
 * `as`: a producer replaces the draw, so it would discard the one thing this
 * builder adds.
 */
export const unique: UniqueStringRegistry = {
  [Kind]: "string",

  whereby: (
    whereby: InputUniqueWhereby,
  ): StringSchema<{ whereby: Whereby; unique: true }> => {
    const label = "T.unique.string.whereby";
    const converted = toWhereby(label, whereby);
    const redraws = toRedraws(label, whereby.redraws);

    return Schema({
      [Kind]: "string",
      [Meta]: {
        whereby: redraws === undefined ? converted : { ...converted, redraws },
        unique: true,
      },
    });
  },
};

function toWhereby(label: string, input: InputWhereby): Whereby {
  return {
    length: toLengthRange(input.length, label),
    ...(input.composition === undefined
      ? {}
      : { composition: input.composition }),
  };
}
