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
import type { Core, Fabricated, Meta as ThisMeta } from "./Types.ts";

/**
 * Nothing to configure (see `Types.ts`'s `Meta`), so `adapt` is this kind's
 * only mapping method — an external library that spells "undefined" differently
 * still needs a way to say so.
 */
export interface Schema<$Adaptations extends Adaptations = {}> extends Core<
  ThisMeta,
  $Adaptations
> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated, $Target>,
  ): UndefinedSchema<$Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt` for the full contract.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (adapting: Adapting<UndefinedSchema<$Adaptations>>) => $Returnable,
  ) => UndefinedSchema<
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `undefined` schema. Every type position outside this alias names it
 * rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type UndefinedSchema<$Adaptations extends Adaptations = {}> =
  Schema<$Adaptations>;

export function Schema<$Adaptations extends Adaptations = {}>(
  schema: Core<ThisMeta, $Adaptations>,
): UndefinedSchema<$Adaptations> {
  return {
    ...schema,
    [Kind]: "undefined",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
