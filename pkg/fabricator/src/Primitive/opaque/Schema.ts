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
import type { Core, Fabricated } from "./Types.ts";

/**
 * Escape hatch for values no kind models — a `Map`, a `Set`, a `URL`, a class
 * instance, a branded type. `produce` is supplied at construction and receives
 * the schema's own seeded stream (`Types.ts`'s `Produce`).
 *
 * No `.as()`, for `always`'s reason: the constructor argument already fully
 * determines production. `adapt` matters more here than for any other kind — an
 * opaque value maps to TypeBox's `Unknown`, which is honest but maximally
 * imprecise, and `.adapt(typebox, ...)` is the only way to say more.
 */
export interface Schema<
  $T = unknown,
  $Adaptations extends Adaptations = {},
> extends Core<$T, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$T>, $Target>,
  ): OpaqueSchema<$T, $Adaptations>;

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
      adapting: Adapting<OpaqueSchema<$T, $Adaptations>>,
    ) => $Returnable,
  ) => OpaqueSchema<
    $T,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `opaque` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type OpaqueSchema<
  $T = unknown,
  $Adaptations extends Adaptations = {},
> = Schema<$T, $Adaptations>;

export function Schema<$T, $Adaptations extends Adaptations = {}>(
  schema: Core<$T, $Adaptations>,
): OpaqueSchema<$T, $Adaptations> {
  return {
    ...schema,
    [Kind]: "opaque",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
