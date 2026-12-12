import type { Adaptations } from "../../Adapter/Types.ts";
import type {
  AnySchema,
  Fabricated as FabricatedBy,
} from "../../Schema/Types.ts";
import type {
  Adaptation,
  Kind,
  Meta,
  Produced,
  Produces,
} from "../../Types.ts";
import type { Resolved, Source } from "../object/derive/Types.ts";

/** The schema whose value is fabricated and declared as `to`'s type. */
export type Definition = AnySchema;

/**
 * Re-exported so this kind's other files (and `Primitive.widen.Source`) name
 * the same `to` contract `object.derive` and `compute` use, rather than
 * restating it.
 */
export type { Denoted, Resolved, Source } from "../object/derive/Types.ts";

/**
 * What `.to(to)` requires of `to`: that every value `definition` fabricates is
 * a value `to` declares. It is `.to`'s `this` parameter (`Registry.ts`):
 * `unknown` when it holds, so any receiver passes; otherwise an object naming
 * both sides, which the receiver is not, so the call fails and says why.
 * Wrapped in a 1-tuple so a union source does not distribute: a bare check on
 * `"a" | 1` against `string` would be `unknown | Error`, which is `unknown`,
 * and pass — the same trap `Schema/Satisfies.ts`'s `SatisfiesThis` records.
 */
export type Widens<$Definition extends Definition, $To extends Source> = [
  FabricatedBy<$Definition>,
] extends [Resolved<$To>]
  ? unknown
  : {
      "source produces": FabricatedBy<$Definition>;
      "but to declares": Resolved<$To>;
    };

/**
 * `definition` is stored after `toSchema`, like every wrapper's. `to` is stored
 * exactly as given, whether a Schema or a builder, so its `[Meta]` and
 * `[Adaptation]` survive: adapters convert it as a nested schema, and
 * `toValueKind` follows it to the kind an override is checked against. `to` is
 * never built, which is why it may be a bare `T.string`/`T.bigint`.
 */
export type Meta<
  $Definition extends Definition = Definition,
  $To extends Source = Source,
> = { definition: $Definition; to: $To };

export interface Core<
  $Definition extends Definition = Definition,
  $To extends Source = Source,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "widen";
  [Meta]: Meta<$Definition, $To>;
  bindings?: unknown[];
  readonly [Produces]?: Produced<Resolved<$To, NonNullable<this["bindings"]>>>;
  readonly [Adaptation]?: $Adaptations;
}
