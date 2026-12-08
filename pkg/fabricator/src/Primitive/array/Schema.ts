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
import type { Core, Definition, Fabricated, InputAdmits } from "./Types.ts";

/**
 * The buildable recipe for an `array`: a single element Schema, repeated
 * `whereby.length` times.
 */
export interface Schema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> extends Core<$Definition, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `whereby`/`definition` forward, not discarding them, so a later `.as(...)`
   * (or future validation of `produce`) still has them to check against.
   */
  as: (
    produce: Produce<Fabricated<$Definition>>,
  ) => ArraySchema<$Definition, $Adaptations>;

  /**
   * State what adapters admit for this schema, widening what `whereby` draws —
   * see `string/Schema.ts`'s `admits` for the full contract.
   */
  admits: (admitted: InputAdmits) => ArraySchema<$Definition, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Definition>, $Target>,
  ): ArraySchema<$Definition, $Adaptations>;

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
      adapting: Adapting<ArraySchema<$Definition, $Adaptations>>,
    ) => $Returnable,
  ) => ArraySchema<
    $Definition,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `array` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type ArraySchema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $Adaptations>;

export function Schema<
  $Definition extends Definition,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Definition, $Adaptations>,
): ArraySchema<$Definition, $Adaptations> {
  return {
    ...schema,
    [Kind]: "array",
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
