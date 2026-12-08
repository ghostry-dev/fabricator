import { withAdaptations, type AdaptationEntry } from "../../Adapter/Core.ts";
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
import { Kind, Meta } from "../../Types.ts";
import { toAdmits } from "./Admits.ts";
import type {
  Core,
  Fabricated,
  Meta as ThisMeta,
  Admits,
  InputAdmits,
} from "./Types.ts";

/**
 * Buildable `string` recipe: length/composition (`whereby` — required, unlike
 * `number`/`date`; no natural bound to fuzz a length to), or opaque production
 * via `as`.
 *
 * `$Meta` is generic (defaulting to the full `Meta` union) so builder return
 * types stay narrow — see `number/Schema.ts`. `$Adaptations` is generic for the
 * same reason, threaded through every builder method so an adaptation survives
 * chaining (see `adapt`).
 */
export interface Schema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> extends Core<$Meta, $Adaptations> {
  /**
   * Layer an opaque production on this schema's existing `[Meta]` — carrying
   * `whereby` forward, not discarding it, so a later `.as(...)` (or future
   * validation of `produce`) still has it to check against.
   */
  as: (produce: Produce<Fabricated>) => StringSchema<$Meta, $Adaptations>;

  /**
   * State what adapters admit for this schema, widening the bounds `whereby`
   * draws — a `length.max` set small for test data need not cap what is
   * accepted at runtime. Canonical `admits`; every other kind's method is the
   * same and points here.
   *
   * Each end named replaces the current one, `Infinity` (`-Infinity` for a
   * `min`) states no limit, and each end left out keeps what is admitted
   * already — by default the drawn bounds, which is what an adapter states
   * without this — so successive calls merge. Admitting may only widen: an end
   * that excludes a value this schema can fabricate throws
   * `AdmitsExcludesDrawError`, since that value would fail its own validation.
   * Under `.as(produce)` nothing is drawn and nothing is checked.
   *
   * `format` and `pattern` ride along: JSON-Schema keywords for what the
   * strings are, merged the same way and never checked against what is drawn.
   * Like `.adapt`, the caller vouches that fabricated values match them —
   * usually by fabricating through `.as(produce)`. `number` takes `multipleOf`
   * the same way.
   *
   * This library validates nothing itself; `admits` only describes the set an
   * adapter translates. `.as(...)` and `.adapt(...)` carry it forward.
   */
  admits: (
    admitted: InputAdmits,
  ) => StringSchema<$Meta & { admits: Admits }, $Adaptations>;

  /**
   * Check that this schema's fabricated value type is assignable to `$Target`.
   * Identity at runtime; the target is not carried into later chained calls —
   * see `object/Schema.ts`'s `satisfies`.
   */
  satisfies<$Target>(
    this: this & SatisfiesThis<Fabricated, $Target>,
  ): StringSchema<$Meta, $Adaptations>;

  /**
   * Override what this schema maps to in one external schema library, for a
   * contract no native kind expresses — a `string` that is really an email, a
   * `date` that must cross the wire as an ISO string. Canonical `adapt`; every
   * other kind's method is the same and points here.
   *
   * `adapter` is the adapter itself, imported from its package
   * (`schema.adapt(typebox, ...)`), not a name. The key this adaptation is
   * filed under comes from it, so naming the wrong adapter is an import error
   * rather than an entry nothing looks up. Several libraries = several chained
   * calls; each replaces only its own adapter's entry.
   *
   * Additive to fabrication: only an adapter reads `[Adaptation]`, so the
   * schema still produces exactly what it did. `Static<ToTypeBox<...>>` and
   * `fabricate()` can therefore disagree — telling an external library
   * something the fabricator doesn't honor is the point; keeping them
   * compatible is the caller's business.
   *
   * Every other builder method carries the map forward, so `.adapt(...)`
   * composes in any order with `.as(...)`/`.whereby(...)`/`.extend(...)`.
   *
   * `produce` receives an {@link Adapting} — `{ schema, meta }` for the schema
   * being adapted. An adaptation deriving from this kind's config destructures
   * `meta`; one building on what it replaces destructures `schema`. See that
   * type; they describe one object, `meta` being that `schema`'s `[Meta]`.
   *
   * That schema carries whichever same-adapter adaptation it replaced
   * (`Adapter/Core.ts`'s `layer`) — so `toTypeBox(schema)` inside one resolves
   * to the previous layer, or this kind's ordinary mapping, and
   * `Type.Intersect([toTypeBox(schema), extra])` reads as it looks. `[Kind]`,
   * `[Meta]`, and `[Adaptation]` are always on it; builder methods are not,
   * when the schema was normalized into an enclosing `object`/`array` field
   * (`toSchema`).
   *
   * `$Returnable` is inferred from `produce`'s return position, not a
   * constraint on the argument, so the adaptation keeps its precise type for
   * the adapter to read off `[Adaptation]`. Bounding it by
   * `ReturnType<$Adapter["convert"]>` rejects a producer returning something
   * that adapter could never emit, at the call site rather than silently at
   * conversion.
   */
  adapt: <
    const $Adapter extends Adapter,
    $Returnable extends ReturnType<$Adapter["convert"]>,
  >(
    adapter: $Adapter,
    produce: (
      adapting: Adapting<StringSchema<$Meta, $Adaptations>>,
    ) => $Returnable,
  ) => StringSchema<
    $Meta,
    WithAdaptations<$Adaptations, AdaptationEntry<$Adapter, $Returnable>>
  >;
}

/**
 * {@link Schema} under this kind's own name, which is the name an editor prints
 * for a `string` schema. Every type position outside this alias names it rather
 * than the interface — see AGENTS.md's "What an editor prints."
 */
export type StringSchema<
  $Meta extends ThisMeta = ThisMeta,
  $Adaptations extends Adaptations = {},
> = Schema<$Meta, $Adaptations>;

export function Schema<
  $Meta extends ThisMeta,
  $Adaptations extends Adaptations = {},
>(schema: Core<$Meta, $Adaptations>): StringSchema<$Meta, $Adaptations> {
  return {
    ...schema,
    [Kind]: "string",
    as: (produce) =>
      Schema({ ...schema, [Meta]: { ...schema[Meta], produce } }),
    admits: (admitted) =>
      Schema({
        ...schema,
        [Meta]: { ...schema[Meta], admits: toAdmits(schema[Meta], admitted) },
      }),
    satisfies,
    adapt: (adapter, produce) =>
      Schema(withAdaptations(schema, adapter, produce)),
  };
}
