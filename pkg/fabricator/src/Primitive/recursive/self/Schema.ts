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
import { Kind } from "../../../Types.ts";
import type { Core, Fabricated } from "./Types.ts";

/**
 * The placeholder `T.recursive`'s body callback receives in place of the schema
 * being defined — everywhere `self` appears, it stands for "recurse one level
 * deeper here." Never constructed directly: `T.recursive` is the only thing
 * that mints one, and only ever hands it to its own callback, so there is no
 * bare `T.self`.
 *
 * No `.as()` — unlike `always`, not because there's nothing left to override,
 * but because there is nothing here _to_ produce: a `self` node carries no
 * value of its own, only a reference to whatever the enclosing recursion
 * currently binds it to. `adapt` still applies, on the same footing as every
 * other kind.
 */
export interface Schema<
  $Adaptations extends Adaptations = {},
> extends Core<$Adaptations> {
  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`. Outside `Schema/Types.ts`'s
   * `$Bindings`, this kind's `Fabricated` is `unknown` — a `self` has no value
   * of its own. Put `.satisfies` on the enclosing
   * `T.recursive(...).whereby(...)` to check the tree.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated, $Target>,
  ): SelfSchema<$Adaptations>;

  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (adapting: Adapting<SelfSchema<$Adaptations>>) => $Returnable,
  ) => SelfSchema<
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `recursive.self` schema. Every type position outside this alias names
 * it rather than the interface — see AGENTS.md's "What an editor prints."
 */
export type SelfSchema<$Adaptations extends Adaptations = {}> =
  Schema<$Adaptations>;

export function Schema<$Adaptations extends Adaptations = {}>(
  schema: Core<$Adaptations>,
): SelfSchema<$Adaptations> {
  return {
    ...schema,
    [Kind]: "recursive.self",
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
