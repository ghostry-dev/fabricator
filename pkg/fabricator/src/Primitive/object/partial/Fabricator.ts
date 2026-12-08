import type { AdaptationsOf } from "../../../Adapter/Types.ts";
import { weighted } from "../../../Distribution/index.ts";
import type {
  Fabricator as BaseFabricator,
  FabricatorContext,
} from "../../../Fabricator/Types.ts";
import { toStreamFromTrace } from "../../../Random/index.ts";
import type { Trace } from "../../../Random/Types.ts";
import {
  Children,
  Kind,
  Meta,
  Omitted,
  type Adaptation,
} from "../../../Types.ts";
import type { Outcome } from "../omittable/Outcomes.ts";
import type { PartialSchema } from "./Schema.ts";
import type { Definition, Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<$Fabricator extends PartialFabricator<any>> =
  $Fabricator extends PartialFabricator<infer $Schema>
    ? Fabricated<$Schema[typeof Meta]["definition"]> | typeof Omitted
    : never;

export type PartialFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = {
  [Kind]: "object.partial";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  /**
   * The wrapped entry's Fabricator, built at this field's own path
   * (`Constructor.ts`'s `buildField`), so a present value is drawn from the
   * stream the field had in the source object.
   */
  [Children]: BaseFabricator<any>;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  /**
   * The presence roll alone, never touching `[Children]`.
   * `object/Fabricator.ts` calls this and fabricates `[Children]` itself,
   * because a compute field may read this version's value whether or not the
   * key is emitted.
   */
  present: () => boolean;
  /**
   * Outside an object, where there is no emission to decide: the wrapped value,
   * or `Omitted`, the same as `object.omittable`'s.
   */
  fabricate: () =>
    | Fabricated<$Schema[typeof Meta]["definition"]>
    | typeof Omitted;
};

/**
 * The path this field's presence roll is traced at: the field's own, or, for a
 * partial version stacked on an earlier one of the same key, a path beneath it
 * that only `depth` names (`Types.ts`'s `Meta`).
 */
export function toRollPath(
  path: ReadonlyArray<string>,
  meta: ThisMeta,
): ReadonlyArray<string> {
  return [...path, ...toRollSuffix(meta)];
}

/**
 * The inverse of {@link toRollPath}: the field's own path, given the path its
 * roll was traced at. A replayed trace carries the roll's path, and the wrapped
 * entry is built at the field's. A path without the suffix is already the
 * field's.
 */
export function toFieldPath(
  path: ReadonlyArray<string>,
  meta: ThisMeta,
): ReadonlyArray<string> {
  const suffix = toRollSuffix(meta);
  const at = path.length - suffix.length;

  return suffix.every((segment, i) => path[at + i] === segment)
    ? path.slice(0, at)
    : path;
}

function toRollSuffix(meta: ThisMeta): ReadonlyArray<string> {
  return meta.depth === undefined ? [] : ["partial", String(meta.depth)];
}

export function isObjectPartialFabricator(
  candidate: BaseFabricator<unknown>,
): candidate is PartialFabricator {
  return candidate[Kind] === "object.partial";
}

/**
 * A presence roll on this field's private stream, 50/50 through the same
 * `weighted()` draw `object.omittable` uses. The stream is keyed by this node's
 * trace, whose `kind` is `"object.partial"`: an earlier version of the same key
 * sits at the same path, and only a kind of its own keeps this roll from
 * repeating an `object.omittable` version's roll there.
 */
export function Fabricator<$Definition extends Definition>(
  context: FabricatorContext<PartialSchema<$Definition>>,
  source: BaseFabricator<any>,
): PartialFabricator<PartialSchema<$Definition>> {
  const { schema, algorithm, trace } = context;

  const pick = weighted<Outcome>(
    [
      [1, "omitted"],
      [1, "value"],
    ],
    toStreamFromTrace(algorithm, trace),
    "T.partial",
  );

  const present = (): boolean => pick() === "value";

  return {
    [Kind]: "object.partial",
    [Meta]: schema[Meta],
    trace,
    [Children]: source,
    present,
    fabricate: () => (present() ? source.fabricate() : Omitted),
  };
}
