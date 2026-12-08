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
import { assertDrawableKeyedWeights } from "../../../Distribution/index.ts";
import type { Produce } from "../../../Random/Types.ts";
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../../Schema/Satisfies.ts";
import type { AnySchema } from "../../../Schema/Types.ts";
import { Kind, Meta } from "../../../Types.ts";
import { outcomes } from "./Outcomes.ts";
import type {
  Core,
  Definition,
  Fabricated,
  Resolved,
  Weights,
} from "./Types.ts";

export interface Schema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> extends Core<$Definition, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `definition` forward, not discarding it, so a later `.as(...)` (or future
   * validation of `produce`) still has it to check against. `produce` may
   * return `undefined` or `Omitted`, so custom logic composes the same way the
   * built-in three-way roll does.
   */
  as: (
    produce: Produce<Resolved<$Definition>>,
  ) => OptionalSchema<$Definition, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`. The produced type includes `|
   * undefined`; omission is a fact about the enclosing object's keys.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Definition>, $Target>,
  ): OptionalSchema<$Definition, $Adaptations>;

  /**
   * Reweight the built-in three-way roll. Keys are optional — an omitted key
   * keeps baseline weight `1`, the same weight the uniform 1/3 split already
   * uses — but that baseline is still relative to whatever else is specified,
   * so `.weighted({ omitted: 0.1 })` shifts every outcome's share, not just
   * `omitted`'s (see `Types.ts`'s `Weights`). Chaining `.weighted(...)` merges
   * into previous weights rather than replacing them, the same layering
   * `.as(...)` uses for `produce`.
   */
  weighted: (weights: Weights) => OptionalSchema<$Definition, $Adaptations>;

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
      adapting: Adapting<OptionalSchema<$Definition, $Adaptations>>,
    ) => $Returnable,
  ) => OptionalSchema<
    $Definition,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `object.optional` schema. Every type position outside this alias names
 * it rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type OptionalSchema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $Adaptations>;

export function Schema<
  $Definition extends Definition,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Definition, $Adaptations>,
): OptionalSchema<$Definition, $Adaptations> {
  return {
    ...schema,
    [Kind]: "object.optional",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    satisfies,
    weighted: (weights) => {
      const merged = { ...schema[Meta].weights, ...weights };
      assertDrawableKeyedWeights("T.optional.weighted", outcomes, merged);

      return Schema({
        ...schema,
        [Meta]: { ...schema[Meta], weights: merged },
      });
    },
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}

export function isObjectOptionalSchema(
  candidate: AnySchema,
): candidate is OptionalSchema {
  return candidate[Kind] === "object.optional";
}
