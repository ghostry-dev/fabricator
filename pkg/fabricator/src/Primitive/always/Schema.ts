import { withAdaptations, type AdaptationEntry } from "../../Adapter/Core.ts";
import type {
  Adaptations,
  Adapter,
  Adapting,
  WithAdaptations,
} from "../../Adapter/Types.ts";
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../Schema/Satisfies.ts";
import { Kind } from "../../Types.ts";
import type { Core, Fabricated, Value } from "./Types.ts";

/**
 * A fixed value, so unlike every other kind there is no `.as()` — nothing left
 * to override about producing it. `adapt` still applies: what a value _means_
 * to an external schema library is a separate question from what it fabricates
 * to, and for a value TypeBox cannot pin exactly (a `symbol`, or any value's
 * _static_ type — see `Adapter/TypeBox`'s `toConst`) it is the only way to
 * close the gap.
 */
export interface Schema<
  $Value extends Value = Value,
  $Adaptations extends Adaptations = {},
> extends Core<$Value, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Value>, $Target>,
  ): AlwaysSchema<$Value, $Adaptations>;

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
      adapting: Adapting<AlwaysSchema<$Value, $Adaptations>>,
    ) => $Returnable,
  ) => AlwaysSchema<
    $Value,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for an `always` schema. Every type position outside this alias names it
 * rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type AlwaysSchema<
  $Value extends Value = Value,
  $Adaptations extends Adaptations = {},
> = Schema<$Value, $Adaptations>;

export function Schema<
  $Value extends Value,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Value, $Adaptations>): AlwaysSchema<$Value, $Adaptations> {
  return {
    ...schema,
    [Kind]: "always",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
