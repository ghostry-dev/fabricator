import type { Limits } from "./Enumeration/Types.ts";
import { toStack } from "#stack";
import { instantiate, overlay } from "./Instance/Core.ts";
import type { Instance, Stack } from "./Instance/Types.ts";
import type { Algorithm, Salt } from "./Random/Types.ts";
import { registry } from "./Schema/Registry.ts";
import type { PlainObject } from "./Utility/Types.ts";

export function initialize<
  const $Registry extends PlainObject = typeof registry,
>(
  config?: Partial<{
    /** The registry of type definers to use — `registry` itself. */
    types: $Registry;

    /**
     * Optional differentiator composed into every stream beside `clock` — it
     * distinguishes runs, it does not generate them. Accepts a single string,
     * or several — several lets a salt be composed out of independent,
     * meaningful parts (a user id, a scenario label) without hand-joining them
     * first. If omitted, the salt is empty (unless `FABRICATOR_SALT` supplies
     * one): wall-clock `clock` is the default entropy, so an unconfigured
     * instance varies by run and replays from `context.clock` alone. Pass a
     * salt when two instances should share a clock but draw different
     * universes, or when `clock: "derived"` should make the salt itself the
     * reproducibility unit.
     */
    salt?: Salt;

    /**
     * Bring your own PRNG: a factory that, given a seed, returns a source of
     * randomness — a `() => number` in `[0, 1)`, a drop-in for `Math.random`.
     * The seed is a whole encoded trace, of which `salt` is one slot, not the
     * `salt` itself. Defaults to the built-in `sfc32` generator, which is not
     * cryptographically secure; a generator that ignores its seed and draws
     * from `crypto.getRandomValues` is, at the cost of all reproducibility.
     */
    algorithm?: Algorithm;

    /**
     * Instance-wide numeric ceilings. `combinatorial` bounds how many instances
     * `combinatorial(...)` may enumerate — the check is eager, it throws at
     * call time before any instance is produced. Defaults to 1024 if omitted.
     * `coverage(...)` carries no entry here: its count is the widest single
     * axis, so there is nothing for a limit to protect against.
     */
    limits?: Limits;

    /**
     * What `T.date.past`/`T.date.future` (and any producer reading
     * `ProduceContext.clock`) resolve "now" against — and, because it sits in
     * every leaf's trace, the default entropy for the instance. Defaults to the
     * wall-clock instant of this `initialize()` call, so an unconfigured run
     * has realistic dates and varies by process, and replays from
     * `context.clock` (with the same empty or supplied `salt`) handed back here
     * as-is. Pass a fixed `Date`, or the same instant as epoch milliseconds, to
     * freeze "now" (and the rest of the run, unless `salt` also differs). A
     * number must be one a `Date` holds unchanged — an integer within ±8.64e15
     * — or this throws `InvalidClockError` rather than adjusting it; an invalid
     * `Date` throws the same way. Pass `"derived"` to derive "now" from the
     * instance salt instead — an instant drawn across the whole representable
     * `Date` span, so an implausible date is the expected outcome of that
     * policy, not a bug. `"derived"` is what makes `salt` alone the
     * reproducibility unit.
     */
    clock?: Date | number | "derived";

    /**
     * The ambient carrier backing `wrap` for this lineage — override only to
     * force a specific one. A choice of carrier and nothing more: lineage
     * identity is the instance's own `ancestry[0]`, so handing the same carrier
     * to two `initialize()` calls does not join them — neither one's reads ever
     * resolve the other's frames.
     *
     * Left unset (the norm), the `#stack` package import picks it: every
     * runtime with `node:async_hooks` — Node, Bun, Deno — gets the
     * `AsyncLocalStorage` carrier, whose frames survive `await` and isolate
     * concurrent `wrap`s; anywhere else falls back to a synchronous LIFO, on
     * which `wrap` rejects an async block rather than silently resolving a
     * later build against this instance. Supplying one is how a test drives the
     * carrier it did not get by condition.
     */
    stack?: Stack;
  }>,
): Instance<$Registry> {
  return instantiate(
    overlay<$Registry>({}, config ?? {}),
    config?.stack ?? toStack(),
  ).instance;
}

export { Omitted } from "./Types.ts";
/**
 * Tags a `Salt` — for `new Fabricator(schema, { salt })`, or `fork`'s own
 * `Overlay.salt` — as composing onto whatever base is in effect, rather than
 * replacing it outright.
 */
export { layer } from "./Random/index.ts";
/**
 * `layer(...)`'s return type, so a caller building one programmatically can
 * name it — the same rationale as the existing `Salt` export.
 */
export type { Layered } from "./Random/Types.ts";
/**
 * Every failure this library raises is an instance of this class — see
 * `src/Error/index.ts` for the full hierarchy. Every subclass is a member of
 * the merged `FabricatorError` namespace, so this one export carries all of
 * them: `e instanceof FabricatorError.InvalidOverrideValueError` works, and
 * `.name` names the same failure.
 */
export { FabricatorError } from "./Error/index.ts";
/**
 * The default registry of type definers, exported so it can be extended via
 * `registry.extend(({ T }) => ({ ... }))` before being passed to `initialize({
 * types })`.
 */
export { registry } from "./Schema/Registry.ts";
/**
 * Canonical `{ value, exclusive }` endpoint stored on `whereby` min/max, plus
 * the call-site union that still accepts a scalar (inclusive). Exported so a
 * named `.whereby(...)` argument or an `.adapt` producer reading `meta` can
 * type it — the same rationale as `Stream`.
 */
export { effectiveDiscrete, toBound } from "./Bound.ts";
export type { Bound, InputBound } from "./Bound.ts";
/**
 * What `.admits(...)` accepts for a group of ends, and how `[Meta].admits`
 * stores it (an absent end states no limit). Exported so an argument built
 * programmatically, or an `.adapt` producer reading `meta.admits`, can be typed
 * — the same rationale as `Bound`.
 */
export type { AdmittedEnds, InputAdmittedEnds } from "./Bound.ts";
/**
 * The `length` shapes `T.string`/`T.array`'s `.whereby(...)` accept and store,
 * and the `distribution` every range-bearing `whereby` takes. Exported so a
 * `whereby` argument built programmatically, or read back off a schema's `meta`
 * in an `.adapt` producer, can be typed — the same rationale as `Bound`.
 * `Distribution` is type-only: a distribution is written as its plain tagged
 * object (`{ kind: "skew", exponent: 4 }`), and the type's namespace members
 * (`Distribution.Normal`, …) name each variant.
 */
export type { Distribution, Range } from "./Distribution/index.ts";
export type { InputLength, Length } from "./Bound.ts";
/**
 * `T.string`'s `composition` vocabulary: the class-weighting and `[weight,
 * source]` forms, and the sources the second form draws from. `classes` holds
 * each built-in class as its code point ranges, so the pair form can mix a
 * class with an arbitrary range (`[[3, classes.lowercase], [1, unicode.bmp]]`);
 * `unicode` holds codespace presets and `range(from, to)`.
 */
export type {
  CharacterClass,
  CharacterSource,
  CodepointRange,
  Composition,
} from "./Primitive/string/Types.ts";
export { classes, unicode } from "./Primitive/string/Constants.ts";
/**
 * Public because it is the type of `ProduceContext`'s `random` member — the
 * seeded stream every kind's `.as(produce)` and `T.opaque`'s producer are
 * handed — so a caller writing either as a named function can name it.
 */
export type { Stream } from "./Random/Types.ts";
/**
 * Uniform pick and Fisher–Yates shuffle over a caller-held list, each taking
 * the `Stream` a producer is already handed. Exported so a caller writing
 * `.as(produce)`, `T.opaque`, or a `T.compute` resolver can draw from a list
 * they already have — the same rationale as the `Stream` export. Prefer
 * `T.enum` when the pick can be a schema: it is enumerable and path-keyed;
 * these helpers are for the cases that cannot.
 */
export { sample, shuffle } from "./Distribution/index.ts";
/**
 * What every kind's `.as(produce)` producer is called with — a single curated
 * object rather than a positional argument list, so a caller writing the
 * producer as a named function can name its parameter. `T.opaque`'s producer
 * takes the same shape.
 */
export type { ProduceContext } from "./Random/Types.ts";
/**
 * What every kind's `.adapt(adapter, produce)` producer is called with — `{
 * schema, meta }` — the same rationale as `Stream`/`ProduceContext` above: a
 * caller writing the producer as a named function can name its parameter.
 * `meta` is the kind's own config, reachable here without importing the `Meta`
 * well-known symbol from `@ghostry/fabricator/internal` — that symbol stays off
 * the path an ordinary caller writing an `.adapt()` call has to walk. The rest
 * of the adapter contract (`walk`, `Adapter`, `Adaptation`, `Adaptations`,
 * `AdaptationsOf`, `Recurse`) is exported from `@ghostry/fabricator/adapting`
 * instead — surface for implementing an adapter, not for calling `.adapt()`.
 */
export type { Adapting } from "./Adapter/Types.ts";
/**
 * The shape `initialize({ salt })` and `new Fabricator(schema, { salt })` both
 * accept — a single string, or several — so a caller building one
 * programmatically (rather than as an inline literal) can name the type.
 */
export type { Salt } from "./Random/Types.ts";
/**
 * The shape that `initialize({ algorithm })` accepts — a seed in, a `[0, 1)`
 * generator out.
 */
export type { Algorithm } from "./Random/Types.ts";
/**
 * Reads the value type a Schema produces, via its phantom `[Produces]` marker —
 * before it is built, which is what a helper accepting a Schema needs — or the
 * value type a built Fabricator produces, off its `fabricate` signature.
 */
export type { Fabricated } from "./Schema/Types.ts";
/**
 * Check that a Schema or built Fabricator produces a value assignable to a
 * supplied type — `.satisfies<T>()` on every kind's Schema is the main form;
 * this function covers a built Fabricator (no schema methods) and a Schema the
 * caller does not want to edit. `SatisfiedBy` is the type-only equivalent. See
 * `Schema/Satisfies.ts`.
 */
export { satisfies } from "./Schema/Satisfies.ts";
export type { SatisfiedBy } from "./Schema/Satisfies.ts";
/**
 * `fabricator.trace`'s type — otherwise unnameable by a caller wanting to hold
 * onto one, the same reason `Stream` is exported above.
 */
export type { Trace } from "./Random/Types.ts";
/**
 * `fork`/`wrap`'s own config shapes, so a caller building an overlay
 * programmatically (rather than as an inline literal) can name them — the same
 * rationale as the existing `Salt` export. `Config` is what `initialize`'s own
 * parameter is a `Partial` of; `Overlay` is what `fork`/`wrap` accept;
 * `Context` is `instance.context`'s own type, so a caller writing a helper that
 * reads it can name the parameter.
 *
 * `Ancestry` comes with `Stack`, whose `visible` takes one, so anyone
 * implementing a carrier can name the parameter. `Token` is deliberately _not_
 * exported: a chain is opaque, its elements are comparable only by identity,
 * and the ordinary "same lineage?" question is `a.root === b.root` rather than
 * anything a caller needs to name.
 */
export type {
  Ancestry,
  Config,
  Context,
  Overlay,
  Stack,
} from "./Instance/Types.ts";

/**
 * `persister`'s type, so a helper that takes one can name its parameter.
 */
export type { Persister } from "./Fabricator/Persister.ts";
/**
 * `capacity`'s type, and what `combinatorial`/`coverage` return, so a caller
 * holding either can name it.
 */
export type { Capacity } from "./Unique/Capacity.ts";
export type { Enumeration } from "./Enumeration/Types.ts";
