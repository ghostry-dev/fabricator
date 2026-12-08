import type { AdaptationEntry } from "../../Adapter/Core.ts";
import type {
  Adaptations,
  Adapter,
  Adapting,
  WithAdaptations,
} from "../../Adapter/Types.ts";
import type { Produce } from "../../Random/Types.ts";
import {
  schemaSatisfies as satisfies,
  type SatisfiesThis,
} from "../../Schema/Satisfies.ts";
import type { AnySchema } from "../../Schema/Types.ts";
import { Kind, Meta } from "../../Types.ts";
import type { ShallowMerge } from "../../Utility/ShallowMerge.ts";
import type { FieldDeriver } from "./derive/Registry.ts";
import type {
  Core,
  Definition,
  Extender,
  Extension,
  Fabricated,
  Override,
  Rebase,
  Rebased,
  Derivation,
} from "./Types.ts";

export type Deriver<
  $Definition extends Definition,
  $Derivation extends Derivation<$Definition>,
> = (params: {
  base: ObjectSchema<$Definition>;
  derive: FieldDeriver<$Definition>;
}) => $Derivation;

export interface Schema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> extends Core<$Definition, $Adaptations> {
  extend: <
    const $Extension extends Definition & Extension<$Definition, $Extension>,
  >(
    extender: Extender<$Definition, $Extension>,
  ) => ObjectSchema<ShallowMerge<$Definition, $Extension>, $Adaptations>;
  derive: <const $Derivation extends Derivation<$Definition>>(
    deriver: Deriver<$Definition, $Derivation>,
  ) => ObjectSchema<ShallowMerge<$Definition, $Derivation>, $Adaptations>;
  override: (
    override: Override<$Definition>,
  ) => ObjectSchema<$Definition, $Adaptations>;

  /**
   * Replace each named field's original version — the one every `.derive()`
   * since read, or replaced from — with the given schema: a reverse override.
   * `.override()` and `.extend()` reach only a field's current version, so this
   * is how a finished schema's derived field gets a different input. See
   * `Registry.ts`'s `rebase`.
   */
  rebase: <const $Rebase extends Definition & Rebase<$Definition, $Rebase>>(
    fields: $Rebase,
  ) => ObjectSchema<Rebased<$Definition, $Rebase>, $Adaptations>;

  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `definition`/`stages` forward, not discarding them, so
   * `extend`/`derive`/`override` keep working (they drop the custom producer
   * again, falling back to definition-based fabrication) and a later `.as(...)`
   * (or future validation of `produce`) still has the definition to check
   * against.
   */
  as: (
    produce: Produce<Fabricated<$Definition>>,
  ) => ObjectSchema<$Definition, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls.
   * Canonical `.satisfies`; every other kind's method is the same and points
   * here. See `Schema/Satisfies.ts` for the `this`-param signature and why the
   * alternatives fail.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated<$Definition>, $Target>,
  ): ObjectSchema<$Definition, $Adaptations>;

  /**
   * Override what this schema maps to in one or more external schema libraries
   * — see `string/Schema.ts`'s `adapt` for the full contract. Carried through
   * `extend`/`derive`/`override`, which all reduce to a fresh `make(...)`
   * (`Registry.ts`) over this same schema.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<ObjectSchema<$Definition, $Adaptations>>,
    ) => $Returnable,
  ) => ObjectSchema<
    $Definition,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `object` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type ObjectSchema<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> = Schema<$Definition, $Adaptations>;

/**
 * Unlike every other kind, `adapt` is _not_ added here but by `Registry.ts`'s
 * `make` alongside `extend`/`derive`/`override`: those three rebuild from
 * `stages` rather than deriving from this object, so the adaptation map has to
 * be threaded through `make` itself or chaining one of them would drop it (see
 * `make`'s `adapt`). `as` and `satisfies` are the methods this factory
 * attaches, so they are what the parameter omits.
 */
export function Schema<
  $Definition extends Definition,
  $Adaptations extends Adaptations = {},
>(
  schema: Omit<ObjectSchema<$Definition, $Adaptations>, "as" | "satisfies">,
): ObjectSchema<$Definition, $Adaptations> {
  return {
    ...schema,
    [Kind]: "object",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    satisfies,
  };
}

export function isObjectSchema(
  candidate: AnySchema,
): candidate is ObjectSchema {
  return candidate[Kind] === "object";
}
