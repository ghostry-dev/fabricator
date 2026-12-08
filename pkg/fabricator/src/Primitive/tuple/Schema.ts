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
import type { Core, Fabricated, Items } from "./Types.ts";

/**
 * Buildable `tuple` recipe: a fixed-length list of slot schemas, each
 * fabricated independently — see `Fabricator.ts` for why that independence (one
 * Fabricator per slot, not one reused across slots like `array`'s single
 * element) is the defining difference from `array`.
 */
export interface Schema<
  $Items extends Items = Items,
  $Adaptations extends Adaptations = {},
> extends Core<$Items, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `items` forward, not discarding it, so a later `.as(...)` (or future
   * validation of `produce`) still has it to check against.
   */
  as: (
    produce: Produce<Fabricated<$Items>>,
  ) => TupleSchema<$Items, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Items>, $Target>,
  ): TupleSchema<$Items, $Adaptations>;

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
      adapting: Adapting<TupleSchema<$Items, $Adaptations>>,
    ) => $Returnable,
  ) => TupleSchema<
    $Items,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `tuple` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type TupleSchema<
  $Items extends Items = Items,
  $Adaptations extends Adaptations = {},
> = Schema<$Items, $Adaptations>;

export function Schema<
  $Items extends Items,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Items, $Adaptations>): TupleSchema<$Items, $Adaptations> {
  return {
    ...schema,
    [Kind]: "tuple",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
