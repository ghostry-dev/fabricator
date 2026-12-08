import {
  withAdaptations,
  type AdaptationEntry,
} from "../../../Adapter/Core.ts";
import type {
  Adaptations,
  Adapter,
  Adapting,
  WithAdaptations,
} from "../../../Adapter/Types.ts";
import type { AnySchema } from "../../../Schema/Types.ts";
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../../Schema/Satisfies.ts";
import { Kind } from "../../../Types.ts";
import type { Core, Resolved, Source } from "./Types.ts";

export interface Schema<
  $Fabricated,
  $Source extends Source,
  $Adaptations extends Adaptations = {},
> extends Core<$Fabricated, $Source, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`. The produced type is `source`'s
   * (`Resolved<$Source>`), not the enclosing object's.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Resolved<$Source>, $Target>,
  ): ComputeSchema<$Fabricated, $Source, $Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt` for the full contract. Adapting the
   * computed field itself, rather than the `source` it derives its shape from,
   * is the way to say the two differ.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<ComputeSchema<$Fabricated, $Source, $Adaptations>>,
    ) => $Returnable,
  ) => ComputeSchema<
    $Fabricated,
    $Source,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `object.compute` schema. Every type position outside this alias names
 * it rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type ComputeSchema<
  $Fabricated,
  $Source extends Source,
  $Adaptations extends Adaptations = {},
> = Schema<$Fabricated, $Source, $Adaptations>;

export function Schema<
  $Fabricated,
  $Source extends Source,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Fabricated, $Source, $Adaptations>,
): ComputeSchema<$Fabricated, $Source, $Adaptations> {
  return {
    ...schema,
    [Kind]: "object.compute",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}

export function isObjectComputeSchema(
  candidate: AnySchema,
): candidate is ComputeSchema<unknown, Source> {
  return candidate[Kind] === "object.compute";
}
