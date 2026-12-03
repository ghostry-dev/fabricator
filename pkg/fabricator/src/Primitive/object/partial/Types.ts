import type { Adaptations } from "../../../Adapter/Types.ts";
import type {
  AnySchema,
  Fabricated as FabricatedBy,
} from "../../../Schema/Types.ts";
import {
  Kind,
  Meta,
  type Adaptation,
  type Produced,
  type Produces,
} from "../../../Types.ts";

/**
 * The stage entry this field wraps, kept as it stood in the source object: an
 * ordinary field, a `[Fixed]` one, or a compute field. `T.partial` never wraps
 * a presence kind (`object.omittable`, `object.optional`, `object.partial`), so
 * this is never one.
 */
export type Definition = AnySchema;

/**
 * The wrapped entry's value. Presence is a fact about the enclosing object's
 * keys, decided at emission, so it is not part of the value type — the same
 * standing as `object.omittable`'s `Fabricated`.
 */
export type Fabricated<
  $Definition extends Definition,
  $Bindings extends unknown[] = [],
> = FabricatedBy<$Definition, $Bindings>;

/**
 * `depth` is one more than the deepest `object.partial` version of the same key
 * beneath this one when `T.partial` made it (`object/Registry.ts`'s
 * `partialize`), a version with no `depth` being `0`, and is absent with none
 * beneath. It only tells versions apart: an earlier one may have been pruned,
 * so it is not a count of them. Every version of a key is built at the same
 * path, and a hidden version still rolls when a compute field reads it as
 * emitted, so two partial versions of one key can both roll in one call:
 * `depth` keeps their rolls on separate streams (`Fabricator.ts`'s
 * `toRollPath`). Stored rather than recounted, so pruning an earlier version
 * never moves a later one's stream.
 */
export type Meta<$Definition extends Definition = Definition> = {
  definition: $Definition;
  depth?: number;
};

export interface Core<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "object.partial";
  [Meta]: Meta<$Definition>;
  bindings?: unknown[];
  readonly [Produces]?: Produced<
    Fabricated<$Definition, NonNullable<this["bindings"]>>
  >;
  readonly [Adaptation]?: $Adaptations;
}
