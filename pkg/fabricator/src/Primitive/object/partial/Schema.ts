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
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../../Schema/Satisfies.ts";
import type { AnySchema } from "../../../Schema/Types.ts";
import { Kind, type Buildable } from "../../../Types.ts";
import type { Core, Definition, Fabricated } from "./Types.ts";

/**
 * No `.as(...)` and no `.weighted(...)`: a partial field is minted only by
 * `T.partial`, and its presence is decided at emission by the enclosing object
 * (`object/Fabricator.ts`), never by a producer standing in for the value.
 */
export interface Schema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> extends Core<$Definition, $Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime — see `object/Schema.ts`'s `satisfies`. The produced
   * type is the wrapped value; omission is a fact about the enclosing object's
   * keys.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Definition>, $Target>,
  ): PartialSchema<$Definition, $Adaptations>;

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
      adapting: Adapting<PartialSchema<$Definition, $Adaptations>>,
    ) => $Returnable,
  ) => PartialSchema<
    $Definition,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `object.partial` schema. Every type position outside this alias names
 * it rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type PartialSchema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $Adaptations>;

/**
 * Takes `[Meta].definition` verbatim — never through `toSchema`, as
 * `T.omittable`'s factory does — because it is a stage entry, already
 * normalized, and may carry `[Fixed]` from `.override()`, which `toSchema`
 * would strip.
 */
export function Schema<
  $Definition extends Definition,
  $Adaptations extends Adaptations = {},
>(
  schema: Core<$Definition, $Adaptations>,
): PartialSchema<$Definition, $Adaptations> {
  return {
    ...schema,
    [Kind]: "object.partial",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}

export function isObjectPartialSchema(
  candidate: AnySchema,
): candidate is PartialSchema {
  return candidate[Kind] === "object.partial";
}

/**
 * For a caller handed a Schema or a built Fabricator (`Constructor.ts`'s
 * `construct`). Narrows to `Core`, the shape the two share, never `Schema`,
 * whose methods a built Fabricator does not have.
 */
export function isObjectPartial(
  candidate: Buildable,
): candidate is Buildable & Core {
  return candidate[Kind] === "object.partial";
}
