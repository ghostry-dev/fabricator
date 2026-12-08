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
   * return `Omitted`, so custom presence logic composes the same way the
   * built-in roll does.
   */
  as: (
    produce: Produce<Resolved<$Definition>>,
  ) => OmittableSchema<$Definition, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`. The produced type is the wrapped
   * value (not `Omitted`); omission is a fact about the enclosing object's
   * keys, which is why this check lives more usefully on the object.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Definition>, $Target>,
  ): OmittableSchema<$Definition, $Adaptations>;

  /**
   * Reweight the built-in presence roll. Keys are optional — an omitted key
   * keeps baseline weight `1`, the same weight the 50/50 split already uses —
   * but that baseline is still relative to whatever else is specified, so
   * `.weighted({ omitted: 0.1 })` shifts both outcomes' shares, not just
   * `omitted`'s (see `Types.ts`'s `Weights`). Chaining `.weighted(...)` merges
   * into previous weights rather than replacing them, the same layering
   * `.as(...)` uses for `produce`.
   */
  weighted: (weights: Weights) => OmittableSchema<$Definition, $Adaptations>;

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
      adapting: Adapting<OmittableSchema<$Definition, $Adaptations>>,
    ) => $Returnable,
  ) => OmittableSchema<
    $Definition,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `object.omittable` schema. Every type position outside this alias names
 * it rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type OmittableSchema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $Adaptations>;

export function Schema<
  $Definition extends Definition,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Definition, $Adaptations>,
): OmittableSchema<$Definition, $Adaptations> {
  return {
    ...schema,
    [Kind]: "object.omittable",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    satisfies,
    weighted: (weights) => {
      const merged = { ...schema[Meta].weights, ...weights };
      assertDrawableKeyedWeights("T.omittable.weighted", outcomes, merged);

      return Schema({
        ...schema,
        [Meta]: { ...schema[Meta], weights: merged },
      });
    },
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}

export function isObjectOmittableSchema(
  candidate: AnySchema,
): candidate is OmittableSchema {
  return candidate[Kind] === "object.omittable";
}
