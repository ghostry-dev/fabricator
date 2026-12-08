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
 * The buildable recipe for an `enum`: a weighted set of member values, one of
 * which is drawn each fabrication. There is no bare form — see `Registry.ts`'s
 * `uniform`/`weighted`, the only way to reach this Schema.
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
  ) => EnumSchema<$Items, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Items>, $Target>,
  ): EnumSchema<$Items, $Adaptations>;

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
      adapting: Adapting<EnumSchema<$Items, $Adaptations>>,
    ) => $Returnable,
  ) => EnumSchema<
    $Items,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `enum` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type EnumSchema<
  $Items extends Items = Items,
  $Adaptations extends Adaptations = {},
> = Schema<$Items, $Adaptations>;

export function Schema<
  $Items extends Items,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Items, $Adaptations>): EnumSchema<$Items, $Adaptations> {
  return {
    ...schema,
    [Kind]: "enum",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
