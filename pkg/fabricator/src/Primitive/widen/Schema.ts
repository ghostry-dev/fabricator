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
import type { Core, Definition, Resolved, Source } from "./Types.ts";

/**
 * Buildable `widen` recipe: `definition`'s value, declared as `to`'s wider
 * type. See `Fabricator.ts` for why the value passes through unchanged.
 */
export interface Schema<
  $Definition extends Definition = Definition,
  $To extends Source = Source,
  $Adaptations extends Adaptations = {},
> extends Core<$Definition, $To, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`. The produced type is `to`'s
   * (`Resolved<$To>`), not `definition`'s.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Resolved<$To>, $Target>,
  ): WidenSchema<$Definition, $To, $Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt` for the full contract. An unadapted
   * widen maps to whatever `to` maps to, honoring any adaptation already on
   * `to`; adapting the widen itself overrides that.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<WidenSchema<$Definition, $To, $Adaptations>>,
    ) => $Returnable,
  ) => WidenSchema<
    $Definition,
    $To,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `widen` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type WidenSchema<
  $Definition extends Definition = Definition,
  $To extends Source = Source,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $To, $Adaptations>;

export function Schema<
  $Definition extends Definition,
  $To extends Source,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Definition, $To, $Adaptations>,
): WidenSchema<$Definition, $To, $Adaptations> {
  return {
    ...schema,
    [Kind]: "widen",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
