import { withAdaptations, type AdaptationEntry } from "../../Adapter/Core.ts";
import type {
  Adaptations,
  Adapter,
  Adapting,
  WithAdaptations,
} from "../../Adapter/Types.ts";
import type { Produce } from "../../Random/Types.ts";
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../Schema/Satisfies.ts";
import { Kind, Meta } from "../../Types.ts";
import { toAdmits } from "./Admits.ts";
import type {
  Core,
  Fabricated,
  Meta as ThisMeta,
  Admits,
  InputAdmitsOf,
} from "./Types.ts";

/**
 * Buildable `Date` recipe: a range/distribution (`whereby`, absent for the
 * full-range bare form), optionally scoped by `mode` to `"past"` (up to now) or
 * `"future"` (from now), or opaque production via `as`.
 *
 * `$Meta` is generic (defaulting to the full `Meta` union) so builder return
 * types stay narrow — e.g. `T.date.past` types as `Schema<{ mode: "past" }>`,
 * not the widened `Schema` — see `number/Schema.ts`.
 */
export interface Schema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> extends Core<$Meta, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `mode`/`whereby` forward, not discarding them, so a later `.as(...)` (or
   * future validation of `produce`) still has them to check against.
   */
  as: (produce: Produce<Fabricated>) => DateSchema<$Meta, $Adaptations>;

  /**
   * State what adapters admit for this schema, widening what `whereby` draws —
   * see `string/Schema.ts`'s `admits` for the full contract. Epoch milliseconds
   * convert as in `whereby`. `past` admits only a `min` and `future` only a
   * `max`: their other end is the clock.
   */
  admits: (
    admitted: InputAdmitsOf<$Meta>,
  ) => DateSchema<$Meta & { admits: Admits }, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated, $Target>,
  ): DateSchema<$Meta, $Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt` for the full contract.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<DateSchema<$Meta, $Adaptations>>,
    ) => $Returnable,
  ) => DateSchema<
    $Meta,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `date` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type DateSchema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> = Schema<$Meta, $Adaptations>;

export function Schema<
  $Meta extends ThisMeta,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Meta, $Adaptations>): DateSchema<$Meta, $Adaptations> {
  return {
    ...schema,
    [Kind]: "date",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    admits: (admitted) =>
      Schema({
        ...schema,
        [Meta]: { ...schema[Meta], admits: toAdmits(schema[Meta], admitted) },
      }),
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
