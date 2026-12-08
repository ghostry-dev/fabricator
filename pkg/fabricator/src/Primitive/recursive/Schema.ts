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
 * A recursive schema, produced by `.whereby({ depth })` — see `Registry.ts` for
 * the builder `T.recursive(body)` itself returns. `terminal` is optional there;
 * omitted, it is derived from `body`.
 *
 * No `.as()`, unlike `array`/`record`: a fully custom whole-value producer
 * would need to be reproducible per depth on its own terms, which is exactly
 * the problem `depth`/`terminal` already solve — deferred rather than ruled
 * out, since adding it later is non-breaking.
 */
export interface Schema<
  $Body = unknown,
  $Adaptations extends Adaptations = {},
> extends Core<$Body, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Body>, $Target>,
  ): RecursiveSchema<$Body, $Adaptations>;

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
      adapting: Adapting<RecursiveSchema<$Body, $Adaptations>>,
    ) => $Returnable,
  ) => RecursiveSchema<
    $Body,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `recursive` schema. Every type position outside this alias names it
 * rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type RecursiveSchema<
  $Body = unknown,
  $Adaptations extends Adaptations = {},
> = Schema<$Body, $Adaptations>;

export function Schema<$Body, $Adaptations extends Adaptations = {}>(
  schema: Core<$Body, $Adaptations>,
): RecursiveSchema<$Body, $Adaptations> {
  return {
    ...schema,
    [Kind]: "recursive",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
