import { FabricatorError } from "../Error/index.ts";
import { toEffectiveSource } from "../Instance/Stack/Visible.ts";
import type { Ancestry, Stack } from "../Instance/Types.ts";
import { Primitive } from "../Primitive/index.ts";
import { stageOf } from "../Primitive/object/Stages.ts";
import { isLayered, normalizeSalt, toRandomSource } from "../Random/index.ts";
import type {
  ConstructionPins,
  ConstructionTrace,
  ConstructorOptions,
  RandomSource,
} from "../Random/Types.ts";
import { toSchema } from "../Schema/Core.ts";
import {
  Adaptation,
  Children,
  Fixed,
  Kind,
  Layer,
  Meta,
  Omitted,
  type Buildable,
} from "../Types.ts";
import { inline } from "../Utility/Core.ts";
import {
  type AsFabricator,
  type ConstructionContext,
  type Exhaustion,
  type Fabricator,
} from "./Types.ts";

/**
 * The type of `construct()` itself, as handed back by `Constructor` — kept
 * separate so `initialize`'s return type (`src/index.ts`) can name it without
 * re-deriving it from `Constructor`'s implementation.
 *
 * Both a call signature and a construct signature: `construct` is a plain
 * `function` that explicitly returns an object, so `new construct(schema)`
 * behaves identically to `construct(schema)` — a `new` call's returned object
 * always replaces the freshly-created `this`. The construct signature lets
 * callers spell `new T.Fabricator(schema)` — or `new Fabricator(schema, { salt
 * })` to pin this one build's salt slot, leaving every other slot to resolve as
 * usual (see `construct()` for what `options.salt` does).
 */
export type Constructor = {
  new <const $Schema extends Buildable>(
    schema: $Schema,
    options?: ConstructorOptions,
  ): AsFabricator<$Schema>;
};

/**
 * Build the untyped recursive core — mirrors `Adapter/TypeBox/index.ts`'s own
 * internal `convert(schema: any)` — and the precisely-typed `construct()`
 * boundary around it, both closed over a single instance's `source` so every
 * fabricator this `construct()` produces draws from that instance's own
 * salt/streams and never another instance's.
 *
 * `stack` is the ambient carrier and `ancestry` is this instance's position in
 * its lineage (`Instance/Core.ts`) — both passed straight through to
 * `resolveScope` on every `construct()` call, never read here directly, so a
 * build reached inside a `wrap` this instance can see resolves against that
 * frame automatically, with nothing threaded through by the caller. `ancestry`
 * is what decides "can see": a frame entered on a sibling instance is not one
 * this `construct()` will ever resolve against.
 *
 * No separate `clock` parameter: `source` already carries its own resolved
 * clock intrinsically (`Random/Types.ts`'s `Options.clock`, baked in when the
 * source was built), and `resolveScope`'s chosen source — the active `wrap`
 * frame's, or this one — is exactly the source whose clock a construction
 * should resolve "now" against. `toConstructionContext` reads it straight off
 * the resolved construction trace rather than threading a second value
 * alongside `source`.
 *
 * `exhaustion` is how this constructor's `T.unique.*` leaves treat running out
 * (`Fabricator/Types.ts`'s `Exhaustion`); only `Enumeration/Enumerate.ts`
 * passes anything but the default.
 */
export function Constructor(
  source: RandomSource,
  stack: Stack,
  ancestry: Ancestry,
  exhaustion: Exhaustion = "throw",
): Constructor {
  /**
   * `schema` is `any` at the parameter: `switch (schema[Kind])` does not
   * narrow. Each case immediately casts to that kind's `Schema` (`const s =
   * schema as Primitive.object.Schema`) and uses `s` for the rest of the
   * branch, so nothing after the discriminant operates on `any`. The parameter
   * must stay `any`, not `Buildable`/`AnySchema` — either of those infers
   * `[Kind]: string`/`[Meta]: PlainObject`, too wide to satisfy any single leaf
   * kind's `Schema` parameter. `toSchema` is assigned back onto `schema` rather
   * than a typed local for the same reason: a generic call with an `any`
   * argument still infers the constraint, and a wider local would make the
   * per-case `as` fail to overlap. Kinds are reached as
   * `Primitive.boolean.Schema`, never a top-level `import * as boolean`: that
   * value binding shadows the TypeScript primitive. Those kinds' `Types.ts`
   * must also stay type-only (see `boolean/Outcomes.ts`) or `export * as
   * boolean` in `Primitive/namespace.ts` drops `[Kind]` off `boolean.Core` the
   * same way.
   *
   * Recurses into itself (not into `construct()`) for `array`/`object` fields.
   *
   * `path` is this node's structural position within the one construction
   * `context` belongs to — a field name, a slot/option index, and so on,
   * extended by exactly one segment per level of nesting (see each branch
   * below). It is what a leaf's own draw is keyed by, alongside `kind`, through
   * `context.toTrace(path, kind)` after the construction-owned trace slots were
   * already resolved once, in `construct()`.
   */
  function make(
    schema: any,
    path: ReadonlyArray<string>,
    context: ConstructionContext,
  ): Fabricator<any> {
    schema = toSchema(schema);
    const kind = schema[Kind];

    const common = {
      algorithm: context.algorithm,
      trace: context.toTrace(path, kind),
      exhaustion: context.exhaustion,
    };

    switch (kind) {
      case "number": {
        const s = schema as Primitive.number.Schema;
        return Primitive.number.Fabricator({ ...common, schema: s });
      }
      case "date": {
        const s = schema as Primitive.date.Schema;
        return Primitive.date.Fabricator({ ...common, schema: s });
      }
      case "boolean": {
        const s = schema as Primitive.boolean.Schema;
        return Primitive.boolean.Fabricator({ ...common, schema: s });
      }
      case "enum": {
        const s = schema as Primitive.enum.Schema;
        return Primitive.enum.Fabricator({ ...common, schema: s });
      }
      case "choice": {
        const s = schema as Primitive.choice.Schema;
        const options = s[Meta].items.map(
          ([weight, item], i) =>
            [weight, make(item, [...path, i.toString(10)], context)] as const,
        );
        return Primitive.choice.Fabricator({ ...common, schema: s }, options);
      }
      case "always": {
        const s = schema as Primitive.always.Schema;
        return Primitive.always.Fabricator({ ...common, schema: s });
      }
      /**
       * Always given a stream, unlike every other produce-driven path — for an
       * opaque value the stream is what produce is called with, so there is
       * nothing to short-circuit. See opaque/Fabricator.ts.
       */
      case "opaque": {
        const s = schema as Primitive.opaque.Schema;
        return Primitive.opaque.Fabricator({ ...common, schema: s });
      }
      case "symbol": {
        const s = schema as Primitive.symbol.Schema;
        return Primitive.symbol.Fabricator({ ...common, schema: s });
      }
      case "undefined": {
        const s = schema as Primitive.undefined.Schema;
        return Primitive.undefined.Fabricator({ ...common, schema: s });
      }
      case "undefinable": {
        const s = schema as Primitive.undefinable.Schema;
        const inner = make(
          s[Meta].definition,
          [...path, "definition"],
          context,
        );
        return Primitive.undefinable.Fabricator(
          { ...common, schema: s },
          inner,
        );
      }
      case "null": {
        const s = schema as Primitive.null.Schema;
        return Primitive.null.Fabricator({ ...common, schema: s });
      }
      case "nullable": {
        const s = schema as Primitive.nullable.Schema;
        const inner = make(
          s[Meta].definition,
          [...path, "definition"],
          context,
        );
        return Primitive.nullable.Fabricator({ ...common, schema: s }, inner);
      }
      case "nullish": {
        const s = schema as Primitive.nullish.Schema;
        const inner = make(
          s[Meta].definition,
          [...path, "definition"],
          context,
        );
        return Primitive.nullish.Fabricator({ ...common, schema: s }, inner);
      }
      case "string": {
        const s = schema as Primitive.string.Schema;
        return Primitive.string.Fabricator({ ...common, schema: s });
      }
      case "bigint": {
        const s = schema as Primitive.bigint.Schema;
        return Primitive.bigint.Fabricator({ ...common, schema: s });
      }
      case "array": {
        const s = schema as Primitive.array.Schema;
        const element = make(s[Meta].definition, [...path, "element"], context);
        return Primitive.array.Fabricator({ ...common, schema: s }, element);
      }
      /**
       * Two independent dispatches — one shared key Fabricator and one shared
       * value Fabricator, each on its own private stream, reused for every
       * entry (the same arrangement `array` has for its single element, not
       * `object`/`tuple`'s one-per-position).
       */
      case "record": {
        const s = schema as Primitive.record.Schema;
        const key = make(s[Meta].key, [...path, "key"], context);
        const value = make(s[Meta].value, [...path, "value"], context);
        return Primitive.record.Fabricator(
          { ...common, schema: s },
          key,
          value,
        );
      }
      /**
       * The one kind that dispatches _itself_ lazily rather than eagerly — see
       * `recursive/Fabricator.ts`. `context.fork` mints a brand new, fully
       * isolated `RandomSource` salted from this node's own draw, so however
       * many times (or however deeply) later `fabricate()` calls end up
       * dispatching `body`/`terminal`, none of it ever touches — or is touched
       * by — this `Constructor()` call's shared `source`. Each lazy expansion
       * opens its own scope on that private source (see
       * `recursive/Fabricator.ts`), so path resets to `[]` beneath it —
       * structural position inside `body`/`terminal` is only meaningful
       * relative to one expansion, not to this node's own outer position.
       *
       * `context.fork`, never the closed-over `source.fork`: a fork inherits
       * its parent's clock and algorithm, and `context.fork` is bound to the
       * ones `resolveScope` picked for this construction — an active `wrap`
       * frame's, or a pinned clock. `source.fork` would hand every expansion
       * the instance's own "now" inside `wrap({ clock })`. Nested inside
       * another recursive schema's body, `context.fork` is that node's private
       * source's `fork`, which carries the same pair.
       */
      case "recursive": {
        const s = schema as Primitive.recursive.Schema;
        return Primitive.recursive.Fabricator(
          { ...common, schema: s },
          context.fork,
          make,
        );
      }
      /**
       * A transient passthrough: resolves against whichever `T.recursive` is
       * currently expanding, via `context.self`. Built unconditionally so a
       * captured `self` schema plus its trace can be reconstructed;
       * `.fabricate()` throws `DetachedSelfError` when `context.self` is absent
       * — a misuse only reachable by holding onto a stale `self` reference
       * outside the `T.recursive` callback it came from, or by replaying a
       * `self` node without its enclosing recursive parent.
       */
      case "recursive.self": {
        const s = schema as Primitive.recursive.self.Schema;
        return Primitive.recursive.self.Fabricator(
          { ...common, schema: s },
          context.self,
        );
      }
      case "tuple": {
        /**
         * Each slot gets its own independently-dispatched Fabricator (see
         * `tuple/Fabricator.ts` for why this, unlike `array`'s single shared
         * `element`, is the point) — `algorithm` still rides along for the
         * `.as(...)` override path, which is what calls `toStreamFromTrace`. A
         * bare tuple draws no randomness of its own, exactly like `object`, but
         * still records `trace` so a nested tuple can be replayed from its own
         * schema.
         */
        const s = schema as Primitive.tuple.Schema;
        const elements = s[Meta].items.map((item, i) =>
          make(item, [...path, i.toString(10)], context),
        );
        return Primitive.tuple.Fabricator({ ...common, schema: s }, elements);
      }
      case "compute": {
        /**
         * `from` slots are dispatched independently, same as `tuple` — each on
         * its own path-keyed stream, extended by `"from"` then the slot index
         * so they cannot collide with each other or with this node's own stream
         * (`resolve` draws from `toStreamFromTrace` on this node's trace). `to`
         * is not dispatched: it names the result's kind only, the same standing
         * as `object.derive`'s `source`.
         */
        const s = schema as Primitive.compute.Schema;
        const from = s[Meta].from.map((item, i) =>
          make(item, [...path, "from", i.toString(10)], context),
        );
        return Primitive.compute.Fabricator({ ...common, schema: s }, from);
      }
      case "widen": {
        /**
         * `definition` is built at this node's own path, with no segment of its
         * own, so a widened schema draws exactly what it would unwidened in the
         * same position. Sharing the path cannot collide: a widen never mints a
         * stream, so the only stream at this path is the source's.
         * `object.partial`'s wrapped entry is built the same way. `to` is not
         * dispatched, the same standing as `compute`'s.
         */
        const s = schema as Primitive.widen.Schema;
        const source = make(s[Meta].definition, path, context);
        return Primitive.widen.Fabricator({ ...common, schema: s }, source);
      }
      /**
       * Only an `object`'s stage entries are derived fields, and those are
       * built by `buildField`. Anywhere else (an array element, a tuple slot, a
       * replay from a field's trace) has no sibling fields to resolve against.
       */
      case "object.derive":
        throw new FabricatorError.DetachedDerivedFieldError();
      case "object.omittable": {
        const s = schema as Primitive.object.omittable.Schema;
        const inner = make(
          s[Meta].definition,
          [...path, "definition"],
          context,
        );
        return Primitive.object.omittable.Fabricator(
          { ...common, schema: s },
          inner,
        );
      }
      case "object.optional": {
        const s = schema as Primitive.object.optional.Schema;
        const inner = make(
          s[Meta].definition,
          [...path, "definition"],
          context,
        );
        return Primitive.object.optional.Fabricator(
          { ...common, schema: s },
          inner,
        );
      }
      /**
       * The wrapped entry is built at this node's own `path`, as `buildField`
       * builds it, so it draws on the stream it had before `T.partial` wrapped
       * it; the two traces differ by `kind`, and by `toRollPath` when this
       * wrapper is stacked on another. Outside an object there is no emission
       * to decide, so this fabricates like `object.omittable`, and a wrapped
       * derived field throws `DetachedDerivedFieldError` here.
       */
      case "object.partial": {
        const s = schema as Primitive.object.partial.Schema;
        const inner = make(s[Meta].definition, path, context);
        return Primitive.object.partial.Fabricator(
          {
            ...common,
            trace: context.toTrace(
              Primitive.object.partial.toRollPath(path, s[Meta]),
              kind,
            ),
            schema: s,
          },
          inner,
        );
      }
      case "object": {
        const s = schema as Primitive.object.Schema;

        /**
         * Every entry of every stage (`object/Stages.ts`), each at `[...path,
         * key]`: a hidden field is dispatched exactly as it would be visibly,
         * so `T.pick`/`T.omit` leave every remaining field on the stream it had
         * in the source. Every version of a key shares that path. Only a
         * `.derive()` adds a second version, and it is a derived field, which
         * draws nothing, so each earlier version keeps its stream too.
         */
        const stages = s[Meta].stages.map((stage) => {
          const built: Primitive.object.Fields = {};
          for (const key of Object.keys(stage)) {
            built[key] = buildField(stage[key]!, [...path, key], context);
          }
          return built;
        });

        const fields: Primitive.object.Fields = {};
        for (const key of Object.keys(s[Meta].definition)) {
          fields[key] = stages[stageOf(s[Meta].stages, key)]![key]!;
        }

        /**
         * `Primitive.object.rehydrate(s)`, not the bare `s`: `toSchema` (above)
         * has already dropped `extend`/`derive` from `s`, but the Fabricator
         * this produces still needs a real, composable Schema for its own
         * `.schema` — rebuilt here from `s[Meta].stages`, the only place left
         * that still has them.
         */
        return Primitive.object.Fabricator(
          { ...common, schema: Primitive.object.rehydrate(s) },
          fields,
          stages,
        );
      }

      default:
        throw new FabricatorError.UnknownKindError(
          String(kind),
          "construction",
        );
    }
  }

  /**
   * One `object` stage entry (`object/Stages.ts`), built at `path`. A derived
   * entry is built here directly, the one place it may be: `make`'s own
   * `"object.derive"` case rejects it everywhere else.
   *
   * A `[Fixed]` entry is still dispatched, and only its `fabricate` is replaced
   * with the fixed value. Path keying means the dispatch can't shift any
   * sibling's stream.
   */
  function buildField(
    fieldSchema: any,
    fieldPath: ReadonlyArray<string>,
    context: ConstructionContext,
  ): Fabricator<any> {
    fieldSchema =
      Fixed in fieldSchema
        ? { ...toSchema(fieldSchema), [Fixed]: fieldSchema[Fixed] }
        : toSchema(fieldSchema);

    /**
     * The wrapped entry goes through `buildField` itself, at this same
     * `fieldPath`, so a wrapped derived field and a wrapped `[Fixed]` one build
     * as they did unwrapped, on the stream they had in the source object. A
     * `[Fixed]` on the wrapper (`.override()` on a `T.partial` result) fixes
     * presence along with the value: a value is always emitted and is what any
     * derived field reading this version reads — re-kinded off `object.derive`
     * like the branch below, so `object/Fabricator.ts` draws it in phase 1 —
     * while `Omitted` is never emitted and leaves the wrapped entry to
     * fabricate for its readers.
     */
    if (Primitive.object.partial.isObjectPartialSchema(fieldSchema)) {
      const inner = buildField(
        fieldSchema[Meta].definition,
        fieldPath,
        context,
      );
      const built = Primitive.object.partial.Fabricator(
        {
          algorithm: context.algorithm,
          trace: context.toTrace(
            Primitive.object.partial.toRollPath(fieldPath, fieldSchema[Meta]),
            "object.partial",
          ),
          exhaustion: context.exhaustion,
          schema: fieldSchema,
        },
        inner,
      );

      if (!(Fixed in fieldSchema)) return built;

      const value = fieldSchema[Fixed];
      if (value === Omitted) {
        const omitted: Primitive.object.partial.PartialFabricator = {
          ...built,
          present: () => false,
          fabricate: () => Omitted,
        };
        return omitted;
      }

      const definition = fieldSchema[Meta].definition;
      const fixed: Primitive.object.partial.PartialFabricator = {
        ...built,
        present: () => true,
        fabricate: () => value,
        [Children]: {
          ...inner,
          [Kind]: Primitive.object.derive.isObjectDeriveSchema(definition)
            ? definition[Meta].source[Kind]
            : inner[Kind],
          fabricate: () => value,
        },
      };
      return fixed;
    }

    if (Primitive.object.derive.isObjectDeriveSchema(fieldSchema)) {
      const built = Primitive.object.derive.Fabricator({
        algorithm: context.algorithm,
        trace: context.toTrace(fieldPath, "object.derive"),
        exhaustion: context.exhaustion,
        schema: fieldSchema,
      });

      if (!(Fixed in fieldSchema)) return built;

      /**
       * Reassigning `[Kind]` off "object.derive" keeps this field out of
       * `object/Fabricator.ts`'s phase-2 deferral — an overridden derived field
       * resolves immediately in phase 1, exactly like an ordinary field.
       * `[Meta]` is left as the derived field's; nothing reads it off of a
       * built field.
       */
      const value = fieldSchema[Fixed];
      return {
        ...built,
        [Kind]: fieldSchema[Meta].source[Kind],
        fabricate: () => value,
      };
    }

    if (Fixed in fieldSchema) {
      const built = make(fieldSchema, fieldPath, context);
      const value = fieldSchema[Fixed];
      return { ...built, fabricate: () => value };
    }

    return make(fieldSchema, fieldPath, context);
  }

  /**
   * The sole place a Fabricator is created: turn a Schema (or an already-built
   * Fabricator, normalized back to the Schema it came from) into a live
   * Fabricator, deriving fresh randomness (from this `Constructor` call's
   * `source`) for whichever leaves actually need it. `make` does the untyped
   * recursive work; this is the one precisely-typed boundary, exactly how
   * `toTypeBox()` relates to its own internal `convert()`.
   *
   * `options.salt` is a pin on the {@link Trace}'s salt slot, no different in
   * kind from `clock`/`ordinal`: it substitutes a value and does nothing else.
   * A bare salt replaces the instance's own, `layer(...)` composes onto
   * whichever base is in effect — the same parity `fork`'s `Overlay.salt` has —
   * and every remaining slot resolves exactly as it would have without it
   * (`resolveScope` below).
   *
   * In particular it does _not_ fork. A salted build draws the next ordinal
   * from this source's ordinary counter, so it shifts, and is shifted by, its
   * neighbours like any other construction. Naming a salt is not a way to hold
   * one build still.
   *
   * Anything that needs an isolated source — its own counters, immune to
   * whatever else the instance builds — forks: `fork`/`wrap`
   * (`Instance/Core.ts`) exist for precisely that, and are one line away. An
   * `options.ordinal` pin is how `combinatorial`/`coverage` build without
   * advancing that counter (`Enumeration/Enumerate.ts`).
   *
   * No per-build algorithm override alongside these: `algorithm` is not a
   * {@link Trace} slot, so there is nothing for it to pin — and instance-wide
   * `initialize({ algorithm })` already covers bringing your own. See
   * `ConstructorOptions` (`Random/Types.ts`).
   */
  function construct<const $Schema extends Buildable>(
    schema: $Schema,
    options: ConstructorOptions = {},
  ): AsFabricator<$Schema> {
    if (typeof options.kind === "string" && options.kind !== schema[Kind]) {
      throw new FabricatorError.TraceKindMismatchError(
        schema[Kind],
        options.kind,
      );
    }

    const context = toConstructionContext(
      source,
      options,
      stack,
      ancestry,
      exhaustion,
    );
    const pinned = options.path ?? [];
    /**
     * A stacked `object.partial`'s trace carries its roll's path, not the one
     * `make` takes. Undone only here, where a replayed path enters: deeper in
     * `make`, a field that happens to be named like the suffix is a real one.
     */
    const path = Primitive.object.partial.isObjectPartial(schema)
      ? Primitive.object.partial.toFieldPath(pinned, schema[Meta])
      : pinned;
    const made = make(schema, path, context);
    const adaptations = schema[Adaptation];

    /**
     * Carried onto the built Fabricator so `toTypeBox(new Fabricator(...))`
     * sees what the Schema declared, matching what `AsFabricator` already says
     * about its type. Only needed here, on the outermost Fabricator: a nested
     * field's adaptation is read off `[Meta].definition` — where `toSchema`
     * kept it — not off the per-field Fabricator, which is internal to
     * `object`/`array` and never handed to an adapter.
     */
    return (
      adaptations ? { ...made, [Adaptation]: adaptations } : made
    ) as AsFabricator<$Schema>;
  }

  /**
   * `as unknown as Constructor`, not a bare `as Constructor`: TypeScript infers
   * only a call signature for a `function` declaration, never the construct
   * signature `Constructor` declares, and a call-only type and a construct-only
   * type don't overlap enough for a direct cast. The `unknown` hop is safe
   * because `construct` is constructible at runtime regardless of what TS
   * infers for it (see `Constructor`) — it always explicitly returns an object,
   * so `new construct(schema)` really does work.
   */
  return construct as unknown as Constructor;
}

/**
 * `clock` is not a field of its own: `toTrace` spreads `trace`, so every node's
 * `trace.clock` _is_ `trace.clock`. `resolveScope`'s resolved
 * `ConstructionTrace` already carries whichever source's clock this
 * construction should resolve "now" against (the active `wrap` frame's, this
 * instance's own, or a pin from a replayed {@link Trace}). No separate
 * resolution needed here: a `RandomSource`'s clock is baked in, as a concrete
 * number, the moment it's built (`Random/index.ts`'s `toRandomSource`), so
 * `trace.clock` is never the unresolved `"derived"` sentinel by the time it
 * reaches this point. `algorithm` is read off `resolved`, not
 * `config.algorithm`: an active `wrap` frame's source may carry a different
 * one.
 *
 * `fork` is built from the same pair, not `resolved.fork`: a fork threads its
 * parent source's clock, and `trace.clock` may be a pin `resolved` knows
 * nothing about (a replayed {@link Trace}, or `{ clock }` on this build).
 */
function toConstructionContext(
  source: RandomSource,
  options: ConstructorOptions,
  stack: Stack,
  ancestry: Ancestry,
  exhaustion: Exhaustion,
): ConstructionContext {
  const { source: resolved, trace } = resolveScope(
    source,
    options,
    stack,
    ancestry,
  );

  return {
    toTrace: (path, kind) => ({ ...trace, path, kind }),
    algorithm: resolved.algorithm,
    fork: (salt) =>
      toRandomSource({
        salt,
        algorithm: resolved.algorithm,
        clock: trace.clock,
      }),
    exhaustion,
  };
}

/**
 * Resolve the construction-owned trace slots for one `new Fabricator(...)` call
 * — both the `RandomSource` to draw from and that source's resolved
 * `ConstructionTrace`. `construct()` calls this exactly once and reuses both
 * across every leaf, rather than re-resolving per leaf.
 *
 * There is only one source to choose between, and `options` never changes it:
 * `base` is the innermost frame `ancestry` can see, if there is one, otherwise
 * this instance's own source. A build inside a `wrap` therefore keeps its own
 * construction counter, exactly as it would under a separately `initialize()`d
 * instance sharing that config — and the branch is a no-op for the wrap's _own_
 * `scope.Fabricator` (`frame.source` already _is_ that instance's `source`),
 * which makes the implicit and explicit routes resolve identically.
 *
 * Visibility is the instance's, not the carrier's: a frame entered on a sibling
 * `fork` is skipped, and the walk continues outward to the innermost frame this
 * instance is actually on the line of (`Instance/Stack/Visible.ts`).
 *
 * Everything `options` can say is a pin, `salt` included, and pins only ever
 * substitute values into the {@link ConstructionTrace} this source resolves.
 * Nothing here forks. That is what keeps the model flat: a salted build is an
 * ordinary build of this source that happens to carry a different salt, so it
 * takes the next ordinal and shifts its neighbours just as any other
 * construction does. Callers wanting an isolated source ask for one with
 * `fork`/`wrap` (`Instance/Core.ts`).
 *
 * `salt` is the one pin `options` does not hand over verbatim, because
 * `layer(...)` is relative: a bare salt normalizes to its own parts, while a
 * layered one resolves against `base.salt` — the instance's own with no visible
 * frame, or the frame's effective salt inside a `wrap`. Reading `base` rather
 * than always `source` matters only for that composition; a bare salt ignores
 * its base's salt entirely, so it can't tell the difference.
 *
 * Pins win over an active `wrap` frame — they are the more specific statement,
 * including a full replayed {@link Trace}. A pinned `ordinal` is what
 * `combinatorial`/`coverage` use so their lazy rebuilds do not advance the
 * instance counter (`Enumeration/Enumerate.ts`).
 */
function resolveScope(
  source: RandomSource,
  options: ConstructorOptions,
  stack: Stack,
  ancestry: Ancestry,
): { source: RandomSource; trace: ConstructionTrace } {
  const base = toEffectiveSource(source, stack, ancestry);

  const salt = inline((): ReadonlyArray<string> | undefined => {
    if (!options.salt) return undefined;
    if (isLayered(options.salt))
      return [...base.salt, ...normalizeSalt(options.salt[Layer])];
    return normalizeSalt(options.salt);
  });

  const pins: ConstructionPins = {
    salt,
    clock: options.clock,
    ordinal: options.ordinal,
  };

  return { source: base, trace: base.toConstructionTrace(pins) };
}
