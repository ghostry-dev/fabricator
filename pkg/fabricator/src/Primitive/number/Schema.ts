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
  InputAdmits,
} from "./Types.ts";

/**
 * Buildable `number` recipe: a range/distribution (`whereby`, absent for the
 * full-range bare form), `integer` for whole-number semantics, a `sequence`
 * counter, or opaque production via `as`. `construct()` derives `fabricate`
 * from this data — no variant carries its own closure until it's built.
 *
 * `$Meta` is generic (defaulting to the full `Meta` union) so builder return
 * types stay narrow — e.g. `T.number.integer.sequence` types as `Schema<{
 * sequence: true; integer: true }>`, not the widened `Schema`, so a downstream
 * conditional (`ToTypeBox`) can still tell an integer schema apart from a bare
 * one.
 */
export interface Schema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> extends Core<$Meta, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `whereby`/`integer`/`sequence` forward, not discarding them, so a later
   * `.as(...)` (or future validation of `produce`) still has them to check
   * against.
   */
  as: (produce: Produce<Fabricated>) => NumberSchema<$Meta, $Adaptations>;

  /**
   * State what adapters admit for this schema, widening what `whereby` draws —
   * see `string/Schema.ts`'s `admits` for the full contract. An omitted
   * `whereby` end is unbounded, so only no limit admits it.
   */
  admits: (
    admitted: InputAdmits,
  ) => NumberSchema<$Meta & { admits: Admits }, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated, $Target>,
  ): NumberSchema<$Meta, $Adaptations>;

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
      adapting: Adapting<NumberSchema<$Meta, $Adaptations>>,
    ) => $Returnable,
  ) => NumberSchema<
    $Meta,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `number` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type NumberSchema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> = Schema<$Meta, $Adaptations>;

export function Schema<
  $Meta extends ThisMeta,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Meta, $Adaptations>): NumberSchema<$Meta, $Adaptations> {
  return {
    ...schema,
    [Kind]: "number",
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
