import type { AdaptationsOf } from "../../Adapter/Types.ts";
import { FabricatorError } from "../../Error/index.ts";
import type {
  Fabricator as BaseFabricator,
  FabricatorContext,
} from "../../Fabricator/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import type { Trace } from "../../Random/Types.ts";
import {
  Children,
  Kind,
  Meta,
  Omitted,
  Present,
  type Adaptation,
} from "../../Types.ts";
import { recordOverride } from "../../Unique/Override.ts";
import { isPollutionKey } from "../../Utility/Core.ts";
import { type PlainObject } from "../../Utility/Types.ts";
import {
  isObjectComputeFabricator,
  type ComputeFabricator,
} from "./compute/Fabricator.ts";
import { isObjectOmittableFabricator } from "./omittable/Fabricator.ts";
import { isObjectOptionalFabricator } from "./optional/Fabricator.ts";
import { isObjectPartialFabricator } from "./partial/Fabricator.ts";
import type { ObjectSchema } from "./Schema.ts";
import { stageOf } from "./Stages.ts";
import type {
  Definition,
  Fabricated,
  Override,
  Meta as ThisMeta,
} from "./Types.ts";

export type Fabrication<$Fabricator extends ObjectFabricator> =
  $Fabricator extends ObjectFabricator<infer $Schema>
    ? Fabricated<$Schema[typeof Meta]["definition"]>
    : never;

export type ObjectFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta<any> },
> = {
  [Kind]: "object";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  [Children]: Fields;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: ObjectSchema<
    $Schema[typeof Meta]["definition"],
    AdaptationsOf<$Schema>
  >;
  /**
   * `overrides`, if given, skips generation for exactly the fields it names —
   * using this Fabricator's already-derived randomness for everything else,
   * never drawing fresh (see `Fabricator()` below). `config.validate` defaults
   * to `true`, delegated to `schema.override(overrides)`'s existing recursive
   * checks (result unused); `{ validate: false }` skips that — used internally
   * when recursing into an already-validated nested override, also available to
   * a caller who already knows their overrides are valid.
   */
  fabricate: (
    overrides?: Override<$Schema[typeof Meta]["definition"]>,
    config?: { validate?: boolean },
  ) => Fabricated<$Schema[typeof Meta]["definition"]>;
};

export function isObjectFabricator(
  candidate: BaseFabricator<unknown>,
): candidate is ObjectFabricator {
  return candidate[Kind] === "object";
}

export type Fields = Record<string, BaseFabricator<unknown>>;

/**
 * Turn an `object` Schema into a live Fabricator, given every field already
 * built by `Constructor.ts` — which owns recursion into nested Schemas, so
 * `object` never calls `construct()` and there's no import cycle with
 * `Constructor.ts`. Schema-baked `.override()`-marked fields (`[Fixed]` in
 * `Types.ts`) are already resolved into literal-valued entries before they
 * reach here. `fabricate`'s `overrides` (below) is a separate per-call
 * mechanism; the two compose.
 *
 * `schema` is echoed as `.schema` unchanged — callers wanting a
 * `toSchema`-normalized Fabricator (no `extend`/`refine`/`override`) pass that;
 * `Constructor.ts`'s `make` passes `object.rehydrate(...)` so a top-level built
 * Fabricator's `.schema` still composes.
 *
 * `stages` is `[Meta].stages` built (`Stages.ts`), and `fields` is each visible
 * key's current version out of it, which is also `[Children]`, so enumeration
 * never pins a hidden field or an earlier version. Two phases: every ordinary
 * entry first, then the compute entries in stage order. A compute entry only
 * reads earlier stages, so stage order is already dependency order. Each is
 * handed exactly its `dependencies`, each at the version current before its
 * stage, with an absent one left out. Hidden entries and earlier versions are
 * fabricated like any other and never emitted. Per-call `overrides` reach only
 * the visible current versions — `.override()` rejects a hidden key, and `{
 * validate: false }` must not let one through — so a compute field reading an
 * earlier version of an overridden key still reads that version.
 *
 * An `object.partial` entry (`T.partial`) decides only whether its key is
 * present. Its value comes from the entry it wraps — drawn in phase 1, or
 * resolved in phase 2 when that is a compute field — whenever the key is
 * present or some compute field from before `T.partial` reads that version, so
 * such a reader is always handed a value and every emitted key is the value the
 * source object would have produced. A compute field minted after `T.partial`
 * reads the key as emitted (`compute/Types.ts`'s `emitted`): handed only when
 * present, so it sees what the object holds. An override value forces the key
 * present and is what every reader reads; `Omitted` and `Present` (`Types.ts`)
 * switch presence alone.
 */
export function Fabricator<$Definition extends Definition>(
  context: FabricatorContext<ObjectSchema<$Definition>>,
  fields: Fields,
  stages: ReadonlyArray<Fields>,
): ObjectFabricator<ObjectSchema<$Definition>> {
  const { schema, algorithm, trace } = context;
  const meta = schema[Meta];

  if (meta.produce) {
    const stream = toStreamFromTrace(algorithm, trace);
    const produce = meta.produce;

    const fabricate = (
      overrides?: Override<$Definition>,
      config?: { validate?: boolean },
    ): Fabricated<$Definition> => {
      const produced = produce({ random: stream, clock: trace.clock });
      if (!overrides) return produced;
      /** Throws on an unknown key or a kind-violating value; result unused. */
      if (config?.validate !== false) schema.override(overrides);

      const result: PlainObject = { ...produced, ...overrides };
      /**
       * `Omitted` forces a key off entirely — the spread above wrote the
       * sentinel itself into `result[k]`, so delete it rather than leave a
       * literal symbol value.
       */
      for (const [k, v] of Object.entries(overrides)) {
        if (v === Omitted) delete result[k];
      }

      return result as Fabricated<$Definition>;
    };

    return {
      [Kind]: "object",
      [Meta]: meta,
      trace,
      [Children]: fields,
      fabricate,
      schema,
    };
  }

  const entries = stages.flatMap((stage, at) =>
    Object.keys(stage).map((key) => {
      const field = stage[key]!;
      /**
       * An `object.partial` entry's value comes from the entry it wraps, which
       * may be a compute field; only its presence is its own.
       */
      const partial = isObjectPartialFabricator(field) ? field : undefined;
      const inner: BaseFabricator<unknown> = partial
        ? partial[Children]
        : field;
      return {
        at,
        key,
        field,
        partial,
        inner,
        visible: fields[key] === field,
        reads: isObjectComputeFabricator(inner)
          ? inner[Meta].dependencies.map((dependency) => ({
              dependency,
              from: stageOf(stages, dependency, at),
              emitted: inner[Meta].emitted?.includes(dependency) ?? false,
            }))
          : [],
      };
    }),
  );

  /**
   * Per stage, the keys whose version there some compute entry reads, split by
   * how (`compute/Types.ts`'s `emitted`). An `object.partial` version in
   * `consumed` is fabricated even when its key is not emitted, so a compute
   * field from before `T.partial` is handed every input. One in `observed`
   * rolls its presence even when hidden, since a compute field after
   * `T.partial` is handed it only when present.
   */
  const consumed = stages.map(() => new Set<string>());
  const observed = stages.map(() => new Set<string>());
  for (const { reads } of entries) {
    for (const { dependency, from, emitted } of reads) {
      (emitted ? observed : consumed)[from]?.add(dependency);
    }
  }

  const fabricate = (
    overrides?: Override<$Definition>,
    config?: { validate?: boolean },
  ): Fabricated<$Definition> => {
    if (overrides && config?.validate !== false) {
      /** Throws on an unknown key or a kind-violating value; result unused. */
      schema.override(overrides);
    }

    /** Each stage's fabricated values; an absent key has no entry. */
    const values = stages.map(() => new Map<string, unknown>());
    const deferred: Array<(typeof entries)[number]> = [];
    /**
     * Per stage, the `object.partial` keys whose presence came up absent: left
     * out of the result when visible, and out of every `emitted` read.
     */
    const absent = stages.map(() => new Set<string>());

    /**
     * Fabricate an entry's value — the wrapped one, for `object.partial` — now,
     * or in phase 2 when it is a compute field.
     */
    const evaluate = (entry: (typeof entries)[number]): void => {
      if (isObjectComputeFabricator(entry.inner)) deferred.push(entry);
      else values[entry.at]!.set(entry.key, entry.inner.fabricate());
    };

    for (const entry of entries) {
      const { at, key, field, partial, visible } = entry;

      if (isPollutionKey(key)) {
        throw new FabricatorError.PrototypePollutionError(key);
      }

      if (visible && overrides && key in overrides) {
        const value: unknown = overrides[key];

        /**
         * Neither sentinel stands in for the value: `Omitted` stops emission
         * and `Present` forces it, and the wrapped entry is fabricated as usual
         * whenever it is emitted or read.
         */
        if (partial && (value === Omitted || value === Present)) {
          if (value === Omitted) absent[at]!.add(key);
          if (value === Present || consumed[at]!.has(key)) evaluate(entry);
          continue;
        }

        /**
         * The override stands in for this field's draw, so a `T.unique.*` leaf
         * beneath it records the value and never draws it later.
         */
        recordOverride(field, value);

        /**
         * Forces this key off entirely — never written, not even as
         * `undefined`.
         */
        if (value === Omitted) continue;

        values[at]!.set(
          key,
          isObjectFabricator(field)
            ? field.fabricate(value as any, { validate: false })
            : value,
        );

        continue;
      }

      /**
       * A hidden `object.partial` version is kept only because a compute field
       * reads it (`Stages.ts`'s `prune`), and is never emitted, so it rolls
       * only when some compute field reads it as emitted.
       */
      if (partial) {
        if ((!visible && !observed[at]!.has(key)) || partial.present()) {
          evaluate(entry);
        } else {
          absent[at]!.add(key);
          if (consumed[at]!.has(key)) evaluate(entry);
        }
        continue;
      }

      if (
        isObjectOmittableFabricator(field)
        || isObjectOptionalFabricator(field)
      ) {
        /**
         * Identical for both: `Omitted` means the key doesn't appear; anything
         * else — including `undefined`, for `object.optional`'s
         * present-as-`undefined` outcome — is written like an ordinary value.
         */
        const value = field.fabricate();
        if (value !== Omitted) values[at]!.set(key, value);
      } else {
        evaluate(entry);
      }
    }

    for (const { at, key, inner, reads } of deferred) {
      const input: PlainObject = {};
      for (const { dependency, from, emitted } of reads) {
        if (emitted && absent[from]?.has(dependency)) continue;
        const read = values[from];
        if (read?.has(dependency)) input[dependency] = read.get(dependency);
      }

      values[at]!.set(
        key,
        (inner as ComputeFabricator<any, any>).fabricate({ fabricated: input }),
      );
    }

    const fabricated: PlainObject = {};
    for (const key of Object.keys(fields)) {
      const at = stageOf(stages, key);
      if (absent[at]!.has(key)) continue;
      const read = values[at]!;
      if (read.has(key)) fabricated[key] = read.get(key);
    }

    return fabricated as Fabricated<$Definition>;
  };

  return {
    [Kind]: "object",
    [Meta]: schema[Meta],
    trace,
    [Children]: fields,
    fabricate,
    schema,
  };
}
