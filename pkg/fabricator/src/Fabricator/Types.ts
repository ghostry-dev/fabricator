import type { Adaptations, AdaptationsOf } from "../Adapter/Types.ts";
import type { Primitive, Kind as SchemaKind } from "../Primitive/index.ts";
import type { Algorithm, RandomSource, Salt, Trace } from "../Random/Types.ts";
import type { Fabricated } from "../Schema/Types.ts";
import type { Adaptation, Kind, Meta, Produced, Produces } from "../Types.ts";
import type { PlainObject } from "../Utility/Types.ts";

/**
 * Threaded through `Constructor.ts`'s `make` for every dispatch of one `new
 * Fabricator(...)` construction — every branch forwards it (extending `path`,
 * never `algorithm`/`self`) into its own nested `make(...)` calls, so it
 * reaches however deeply a leaf sits nested through
 * `array`/`object`/`tuple`/etc.
 *
 * `toTrace` records this node's {@link Trace} — a plain object literal, no
 * hashing. Hashing is paid only where a kind actually calls
 * `toStreamFromTrace(algorithm, trace)`. Bound once in `construct()` to this
 * one construction's already-resolved `RandomSource`/`ConstructionTrace` pair
 * (see `Constructor.ts`'s `resolveScope`) — every leaf calls `toTrace` with
 * only its own structural `path` and kind, never re-resolving the
 * construction-owned slots itself. `T.recursive` is the one kind that rebinds
 * `toTrace`: each lazy expansion resolves its construction trace on the node's
 * own private forked `RandomSource` (see `recursive/Fabricator.ts`), so a
 * data-dependent expansion count can never perturb, or be perturbed by,
 * anything else built from the same `initialize()` instance —
 * `RandomSource.fork` (`Random/Types.ts`) is the isolation primitive.
 *
 * `algorithm` rather than the `RandomSource` itself: stream derivation depends
 * on no per-source state, and a leaf has no business with
 * `toConstructionTrace`. `clock` is not a field of its own — it is always
 * `trace.clock`.
 *
 * `fork` mints `T.recursive`'s private source, and is bound to this
 * construction's _resolved_ algorithm and clock rather than the instance's: an
 * active `wrap` frame's, or a pinned clock from a replayed {@link Trace}. A
 * fork carries only its parent's algorithm and clock forward (its salt is the
 * argument), so those two are all that make one fork differ from another, and
 * the instance's own `source.fork` would silently give a recursive expansion
 * the instance's "now" inside `wrap({ clock })`. An expansion rebinds it to its
 * private source's `fork`, which carries the same pair.
 *
 * `self` is what makes `case "recursive.self"` resolve to "recurse one level
 * deeper, right now" — absent outside any active recursion, which is how `case
 * "recursive.self"` detects and rejects a `self` node used where none applies.
 */
export type ConstructionContext = {
  toTrace: (path: ReadonlyArray<string>, kind: string) => Trace;
  algorithm: Algorithm;
  fork: (salt: Salt) => RandomSource;
  self?: (() => unknown) | undefined;
  exhaustion: Exhaustion;
};

/**
 * What a `T.unique.*` leaf does once its values run out. `"throw"` everywhere
 * except `combinatorial`/`coverage`, whose builds pass `"cycle"`
 * (`Enumeration/Enumerate.ts`): an enumeration is a testing schedule over its
 * axes, and a unique leaf with fewer values than the schedule has instances
 * starts a fresh round rather than failing the schedule partway. Carried on the
 * construction rather than the Schema, so the same Schema throws when built
 * anywhere else. Unique collections are unaffected: cycling inside one array
 * would repeat a member within one value.
 */
export type Exhaustion = "throw" | "cycle";

/**
 * What every kind's `Fabricator(...)` receives in place of a repeated `(schema,
 * algorithm, trace)` positional list — `Constructor.ts`'s `make` builds one per
 * dispatched node from its own `ConstructionContext`. `trace` is already
 * path-bound and built eagerly, so a kind that never draws still records one
 * without calling `toStreamFromTrace`. Laziness is load-bearing: `toTrace` is a
 * plain object literal, and hashing is paid only where a kind actually calls
 * `toStreamFromTrace(algorithm, trace)`. The guard is the call site's own `if
 * (meta.produce)` branch (or the equivalent drawing path), not an unevaluated
 * closure. `algorithm` rather than the `RandomSource`: derivation depends on no
 * per-source state, and a leaf has no business with
 * `toConstructionTrace`/`fork`. No `clock`: it is `trace.clock`, always. A
 * kind-specific extra — an array's `element`, an object's `fields`, a choice's
 * `weightings` — still follows as its own trailing parameter: those vary per
 * kind and were never part of the shared prefix this replaces.
 */
export type FabricatorContext<$Schema> = {
  schema: $Schema;
  algorithm: Algorithm;
  trace: Trace;
  exhaustion: Exhaustion;
};

/**
 * The most basic interface for a typed Fabricator. No type introspection is
 * possible.
 */
export type NaiveFabricator<$T> = { fabricate: () => $T };

/**
 * What every kind's `construct()` produces: a `NaiveFabricator` that also hands
 * back the Schema it was built from, via the same `[Kind]`/`[Meta]` a Schema
 * itself carries — so a built Fabricator can be passed back into
 * `object`/`array`/a registry `.extend()` anywhere a Schema is expected (see
 * `toSchema`).
 */
export type Fabricator<$T> = NaiveFabricator<$T> & {
  [Kind]: SchemaKind;
  [Meta]: PlainObject;
  readonly trace: Trace;
  /**
   * Carried over from the Schema by `Constructor.ts`'s `make` — inert to
   * fabrication, but it has to survive building for an adapter handed a built
   * Fabricator to see what the Schema declared (see `Adapter/Types.ts`).
   */
  readonly [Adaptation]?: Adaptations;
};

/**
 * The value type a built Fabricator produces — read directly off its
 * `fabricate` signature. Every kind's `construct()` output shares the exact
 * same shape (`NaiveFabricator<$T>` plus `[Kind]`/`[Meta]`, see this file's
 * `Fabricator<$T>`), so there's nothing to dispatch per kind here — unlike
 * `Schema/Types.ts`'s `Fabricated`, which reads a Schema's phantom `[Produces]`
 * marker for the pre-`construct()` case, this only ever needs to unwrap an
 * already-uniform `fabricate: () => $T`.
 */
export type Fabrication<$Fabricator extends NaiveFabricator<any>> =
  $Fabricator extends NaiveFabricator<infer $T> ? $T : never;

/**
 * Maps a Schema (or an already-built Fabricator of the same kind — see the
 * `object` branch, and every other branch below since each kind's `Schema` also
 * carries a required `as` method a built Fabricator never has) to the precise,
 * kind-specific `Fabricator<...>` type it builds into. Mirrors
 * `Adapter/TypeBox/index.ts`'s `ToTypeBox` dispatch. Falls back to the loose
 * base `Fabricator<Fabricated<$Schema>>` for anything unmatched.
 *
 * No branch here needs to do anything about `[Adaptation]`: each kind's own
 * `Fabricator<$Schema>` reads it back off `$Schema` via `AdaptationsOf`, so an
 * adapted Schema's Fabricator carries the map without this dispatch (or an
 * intersection on top of it, which the warning below would otherwise apply to)
 * having to mention it. `object.derive` is the one exception, taking its
 * `$Adaptations` explicitly because its Fabricator is parameterized by the
 * resolver's input and source rather than by the Schema.
 *
 * Every branch's own `Fabricator<$Schema>` type already carries a `.schema`
 * field (see each kind's `Core.ts`) — _not_ added here via an extra `& {
 * schema: ... }` intersection: wrapping an already-named type in a fresh
 * intersection defeats a later `infer` over it (e.g. each kind's own
 * `Fabrication<$Fabricator>` helper, which narrows via `extends
 * Fabricator<infer $Schema>`) — TypeScript can't always decompose the
 * intersection back to recover `$Schema`, and silently widens to the generic's
 * constraint instead.
 */
/* oxfmt-ignore */
export type AsFabricator<$Schema> =
  /**
   * `<any>`, not bare `Primitive.object.Schema | Primitive.object.Fabricator`:
   * `Primitive.object.Schema` is an interface whose `derive` method uses
   * `$Definition` contravariantly (nested inside `Deriver`/`FieldDeriver`),
   * so `Primitive.object.Schema<{ narrow definition }>` doesn't actually extend
   * the *default*-parameterized bare `Primitive.object.Schema`
   * (`Definition<AnySchema>`) — comparing against `<any>` sidesteps
   * that variance check entirely, the same way `ToTypeBox`'s object
   * branch sidesteps it by never referencing `derive`/`extend` at all
   * (see its structural `[Meta].definition` check).
   */
  $Schema extends Primitive.object.Core
    ? Primitive.object.ObjectFabricator<$Schema> :

  $Schema extends Primitive.object.derive.Core<infer $Fabricated, infer $Source>
    ? Primitive.object.derive.DeriveFabricator<$Fabricated, $Source, AdaptationsOf<$Schema>> :

  $Schema extends Primitive.object.omittable.Core
    ? Primitive.object.omittable.OmittableFabricator<$Schema> :

  $Schema extends Primitive.object.optional.Core
    ? Primitive.object.optional.OptionalFabricator<$Schema> :

  $Schema extends Primitive.object.partial.Core
    ? Primitive.object.partial.PartialFabricator<$Schema> :

  $Schema extends Primitive.array.Core
    ? Primitive.array.ArrayFabricator<$Schema> :

  $Schema extends Primitive.opaque.Core
    ? Primitive.opaque.OpaqueFabricator<$Schema> :

  $Schema extends Primitive.record.Core
    ? Primitive.record.RecordFabricator<$Schema> :

  $Schema extends Primitive.recursive.Core
    ? Primitive.recursive.RecursiveFabricator<$Schema> :

  /**
   * `self` is never independently built in ordinary use — it only ever
   * appears nested inside a `T.recursive` body, resolved by
   * `Constructor.ts`'s `make` context, not through this boundary. `[]`
   * (unbound) is the same default `self.Core` itself falls back to.
   */
  $Schema extends Primitive.recursive.self.Core
    ? Primitive.recursive.self.SelfFabricator<[]> :

  $Schema extends Primitive.tuple.Core
    ? Primitive.tuple.TupleFabricator<$Schema> :

  $Schema extends Primitive.compute.Core
    ? Primitive.compute.ComputeFabricator<$Schema> :

  $Schema extends Primitive.widen.Core
    ? Primitive.widen.WidenFabricator<$Schema> :

  $Schema extends Primitive.always.Core
    ? Primitive.always.AlwaysFabricator<$Schema> :

  $Schema extends Primitive.bigint.Core
    ? Primitive.bigint.BigintFabricator<$Schema> :

  $Schema extends Primitive.boolean.Core
    ? Primitive.boolean.BooleanFabricator<$Schema> :

  $Schema extends Primitive.choice.Core
    ? Primitive.choice.ChoiceFabricator<$Schema> :

  $Schema extends Primitive.enum.Core
    ? Primitive.enum.EnumFabricator<$Schema> :

  $Schema extends Primitive.date.Core
    ? Primitive.date.DateFabricator<$Schema> :

  $Schema extends Primitive.number.Core
    ? Primitive.number.NumberFabricator<$Schema> :

  $Schema extends Primitive.string.Core
    ? Primitive.string.StringFabricator<$Schema> :

  $Schema extends Primitive.symbol.Core
    ? Primitive.symbol.SymbolFabricator<$Schema> :

  $Schema extends Primitive.undefined.Core
    ? Primitive.undefined.UndefinedFabricator<$Schema> :

  $Schema extends Primitive.undefinable.Core
    ? Primitive.undefinable.UndefinableFabricator<$Schema> :

  $Schema extends Primitive.null.Core
    ? Primitive.null.NullFabricator<$Schema> :

  $Schema extends Primitive.nullable.Core
    ? Primitive.nullable.NullableFabricator<$Schema> :

  $Schema extends Primitive.nullish.Core
    ? Primitive.nullish.NullishFabricator<$Schema> :

  $Schema extends { readonly [Produces]?: Produced<unknown> }
    ? Fabricator<Fabricated<$Schema>> :

  Fabricator<unknown>;
