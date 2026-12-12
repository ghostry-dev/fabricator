import { effectiveDiscrete, effectiveDiscreteBigint } from "../Bound.ts";
import { isDrawable } from "../Distribution/index.ts";
import { toEpochRange } from "../Primitive/date/Defaults.ts";
import { toStringDomain } from "../Primitive/string/Capacity.ts";
import { isObjectPartialSchema } from "../Primitive/object/partial/Schema.ts";
import { toSchema } from "../Schema/Core.ts";
import type { AnySchema } from "../Schema/Types.ts";
import { Fixed, Kind, Meta, Omitted, type Buildable } from "../Types.ts";
import { toNumberCapacity, toRangeCapacity } from "./Distinct.ts";
import { toDistinctValues } from "./Strategy.ts";

/**
 * How many times one built Fabricator of `schema` can `fabricate()` before a
 * `T.unique.*` leaf runs out, or `undefined` when no leaf has a known limit.
 * The answer for a fresh Fabricator: it does not count what an existing one has
 * already drawn.
 */
export type Capacity = (schema: Buildable) => bigint | undefined;

/**
 * Walk `schema` — the Schema, not a build, so nothing is constructed, no
 * ordinal is taken, and an object's hidden fields are seen — and take the
 * tightest limit any unique leaf sets. A leaf allows `capacity / draws`
 * fabrications, `draws` being the most times one fabrication can reach it: one,
 * multiplied by `length.max`/`size.max` for each array or record above it.
 *
 * Conservative where a leaf may not draw at all: one behind a presence wrapper
 * or a `choice` option is counted as drawing every time. Not counted, since
 * they never limit one Fabricator's fabrications:
 *
 * - a unique collection's members, distinct only within each value and checked
 *   against the length at construction;
 * - anything under `T.recursive`, whose expansions each build afresh;
 * - a `[Fixed]` field and an `object.derive` source, which never draw;
 * - any node with `.as(...)`, whose producer replaces everything beneath it;
 * - a leaf of unknown size, such as a continuous `T.unique.number` range.
 *
 * `clock` resolves a `date` leaf's `past`/`future` end.
 */
export function toCapacity(
  schema: Buildable,
  clock: number,
): bigint | undefined {
  const limits: bigint[] = [];

  walk(toSchema(schema), BigInt(1), clock, limits);

  return limits.reduce<bigint | undefined>(
    (tightest, limit) =>
      tightest === undefined || limit < tightest ? limit : tightest,
    undefined,
  );
}

/** @mutates limits */
function walk(node: any, draws: bigint, clock: number, limits: bigint[]): void {
  const meta = node?.[Meta];
  if (!meta || meta.produce || draws === BigInt(0)) return;

  if (meta.unique === true && node[Kind] !== "record") {
    const capacity = toLeafCapacity(node[Kind], meta, clock);
    if (capacity !== undefined) limits.push(capacity / draws);
    return;
  }

  const visit = (child: unknown, times = draws) =>
    walk(child, times, clock, limits);

  switch (node[Kind]) {
    case "object": {
      /**
       * Every stage entry draws: hidden fields and earlier versions too. A
       * `T.partial` field fixed to `Omitted` is never emitted but may still
       * draw for a derived field reading it, so it counts.
       */
      for (const stage of meta.stages) {
        for (const field of Object.values<any>(stage)) {
          if (Fixed in field && !isFixedOmittedPartial(field)) continue;
          visit(field);
        }
      }
      return;
    }
    case "tuple":
      meta.items.forEach((item: unknown) => visit(item));
      return;
    case "compute":
      meta.from.forEach((item: unknown) => visit(item));
      return;
    case "widen":
      visit(meta.definition);
      return;
    case "choice":
      for (const [weight, option] of meta.items) {
        if (isDrawable(weight)) visit(option);
      }
      return;
    case "nullable":
    case "nullish":
    case "undefinable":
    case "object.omittable":
    case "object.optional":
      visit(meta.definition);
      return;
    /**
     * The wrapped entry is a stage entry, so a `[Fixed]` one never draws — the
     * check the `object` case makes for its own entries.
     */
    case "object.partial":
      if (!(Fixed in meta.definition)) visit(meta.definition);
      return;
    case "array": {
      const { max } = effectiveDiscrete(
        meta.whereby.length.min,
        meta.whereby.length.max,
      );
      visit(meta.definition, draws * BigInt(max));
      return;
    }
    case "record": {
      const max = meta.unique
        ? effectiveDiscrete(meta.whereby.size.min, meta.whereby.size.max).max
        : meta.whereby.size.max;
      visit(meta.key, draws * BigInt(max));
      visit(meta.value, draws * BigInt(max));
      return;
    }
    default:
      return;
  }
}

/**
 * How many distinct values a unique leaf of `kind` can produce — the same count
 * its strategy exhausts at (`Unique/Distinct.ts`, `Unique/Strategy.ts`,
 * `string/Capacity.ts`).
 */
function toLeafCapacity(
  kind: string,
  meta: any,
  clock: number,
): bigint | undefined {
  switch (kind) {
    case "enum":
      return BigInt(toDistinctValues(meta.items).values.length);
    case "number":
      return toNumberCapacity(meta);
    case "bigint": {
      const range = effectiveDiscreteBigint(meta.whereby.min, meta.whereby.max);
      return range.max - range.min + BigInt(1);
    }
    case "date":
      return toRangeCapacity(toEpochRange(meta, clock));
    case "string":
      return toStringDomain(meta.whereby).capacity;
    default:
      return undefined;
  }
}

function isFixedOmittedPartial(field: AnySchema): boolean {
  return (
    isObjectPartialSchema(field) && Fixed in field && field[Fixed] === Omitted
  );
}
