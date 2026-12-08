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
import type { Core, Fabricated, Key, Value, InputAdmits } from "./Types.ts";

/**
 * The buildable recipe for a `record`: a key Schema and a value Schema, drawn
 * `whereby.size` times. `array`'s sibling — one repeated value shape and a
 * fuzzed count — but keyed rather than indexed.
 */
export interface Schema<
  $Key extends Key = Key,
  $Value extends Value = Value,
  $Adaptations extends Adaptations = {},
> extends Core<$Key, $Value, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `whereby`/`key`/`value` forward, not discarding them, so a later `.as(...)`
   * (or future validation of `produce`) still has them to check against.
   */
  as: (
    produce: Produce<Fabricated<$Key, $Value>>,
  ) => RecordSchema<$Key, $Value, $Adaptations>;

  /**
   * State what adapters admit for this schema, widening what `whereby` draws —
   * see `string/Schema.ts`'s `admits` for the full contract. A plain record
   * fabricates `[minTried >= 1 ? 1 : 0, size.max]` entries, since colliding
   * keys collapse; a unique record its drawn `size`.
   */
  admits: (admitted: InputAdmits) => RecordSchema<$Key, $Value, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Key, $Value>, $Target>,
  ): RecordSchema<$Key, $Value, $Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt`. Particularly relevant here: a
   * symbol-keyed record has no TypeBox counterpart (`Adapter/TypeBox`'s
   * `record` case), so this is the only way to give one a mapping.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<RecordSchema<$Key, $Value, $Adaptations>>,
    ) => $Returnable,
  ) => RecordSchema<
    $Key,
    $Value,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `record` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type RecordSchema<
  $Key extends Key = Key,
  $Value extends Value = Value,
  $Adaptations extends Adaptations = {},
> = Schema<$Key, $Value, $Adaptations>;

export function Schema<
  $Key extends Key,
  $Value extends Value,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Key, $Value, $Adaptations>,
): RecordSchema<$Key, $Value, $Adaptations> {
  return {
    ...schema,
    [Kind]: "record",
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
