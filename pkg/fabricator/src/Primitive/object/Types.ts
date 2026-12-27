import type { Adaptations } from "../../Adapter/Types.ts";
import type { Produce } from "../../Random/Types.ts";
import type {
  AnySchema,
  Fabricated as FabricatedBy,
} from "../../Schema/Types.ts";
import {
  Kind,
  Meta,
  type Adaptation,
  type Omitted,
  type Produced,
  type Produces,
} from "../../Types.ts";
import { type Pretty } from "../../Utility/Types.ts";
import type { DeriveSchema } from "./derive/Schema.ts";
import type { PartialSchema } from "./partial/Schema.ts";
import type { Stages } from "./Stages.ts";

export type Definition<$Schema = AnySchema> = { [_ in string]: $Schema };

/**
 * Constraint for a derivation's values. The source schema differs per property,
 * so it must be `any` (not `AnySchema`) to stay assignable across every
 * property's own `$Source`. Constraint only: precise types still flow via
 * `$Derivation`.
 */
export type Derivation<$Definition extends Definition> = Definition<
  DeriveSchema<Fabricated<$Definition>, any>
>;

export type Extender<
  $Definition extends Definition,
  $Extension extends Definition,
> = (params: { base: $Definition }) => $Extension;

/**
 * What `T.object(...)`/`.extend(...)` expect in place of a derived entry, so
 * the type error reads as the fix. `Registry.ts` throws
 * `DerivedFieldOutsideDeriveError` for one that gets past the type.
 */
type DerivedFieldOutsideDerive =
  "Add derived fields with `.derive(({ derive }) => ...)`";

/**
 * Checked structurally, like `Override`: a derived field's `Schema` would bring
 * `derive`'s contravariance with it. Looks through `object.partial`, which
 * `T.partial` wraps a derived field in where it stands: still a derived field,
 * reading the object as of its own stage.
 */
type IsDerivedField<$Entry> = $Entry extends { [Kind]: "object.derive" }
  ? true
  : $Entry extends {
        [Kind]: "object.partial";
        [Meta]: { definition: { [Kind]: "object.derive" } };
      }
    ? true
    : false;

/**
 * `T.object(...)`'s fields, each derived entry swapped for
 * {@link DerivedFieldOutsideDerive}: a derived field reads the object as of the
 * `.derive()` stage that minted it, so it only enters through that stage.
 */
export type PlainFields<$Definition extends Definition> = {
  [$K in keyof $Definition]: IsDerivedField<$Definition[$K]> extends true
    ? DerivedFieldOutsideDerive
    : $Definition[$K];
};

/**
 * What a derived entry's resolver is handed, or `{}` for any other entry: not
 * `never`, whose `keyof` is every key. Looks through `object.partial`, like
 * {@link IsDerivedField}.
 */
type ReaderInput<$Entry> = $Entry extends {
  [Kind]: "object.partial";
  [Meta]: { definition: infer $Inner };
}
  ? ReaderInput<$Inner>
  : $Entry extends {
        [Kind]: "object.derive";
        [Meta]: { resolve: (input: infer $Input) => any };
      }
    ? $Input
    : {};

/**
 * Every key some derived entry of `$Definition` reads, other than the entry at
 * that key itself: one that replaced its key reads the previous version, which
 * `.extend()` never touches.
 */
type ReadKeys<$Definition extends Definition> = {
  [$K in keyof $Definition]: Exclude<keyof ReaderInput<$Definition[$K]>, $K>;
}[keyof $Definition];

/**
 * The keys of a resolver's input it must be handed: not optional. Tested as `{}
 * extends Pick<…>`, never `undefined extends …`, which would take a required
 * key whose value may be `undefined` (`T.undefinable`) for an optional one.
 */
type RequiredKeys<$Input> = {
  [$K in keyof $Input]-?: {} extends Pick<$Input, $K> ? never : $K;
}[keyof $Input];

/**
 * {@link ReadKeys} narrowed to those some reader must be handed. `.extend()` may
 * not give one of these a kind that can leave it out: a reader's value check
 * sees only the value type, which `T.omittable` and `T.partial` leave
 * unchanged.
 */
type RequiredReadKeys<$Definition extends Definition> = {
  [$K in keyof $Definition]: Exclude<
    RequiredKeys<ReaderInput<$Definition[$K]>>,
    $K
  >;
}[keyof $Definition];

/** Whether an entry of this kind can leave its key out of the object. */
type MayOmit<$Entry> = $Entry extends { [Kind]: PresenceKind } ? true : false;

/**
 * The error for a field some derived entry must be handed, given a kind that
 * can leave it out.
 */
type OmittedByReader<$Key> =
  `"${$Key & string}" is read by a derived field that requires it, so it cannot be made optional`;

/**
 * What `.extend(...)` may return: {@link PlainFields}, and a field some derived
 * entry reads keeps a type that reader can take. `.extend()` replaces a field
 * where it stands, so a reader would otherwise be handed a value its resolver
 * was not typed for, or no value at all where it requires one ({@link
 * RequiredReadKeys}). A field nothing reads may change type freely.
 */
export type Extension<
  $Definition extends Definition,
  $Extension extends Definition,
> = {
  [$K in keyof $Extension]: IsDerivedField<$Extension[$K]> extends true
    ? DerivedFieldOutsideDerive
    : [MayOmit<$Extension[$K]>, $K] extends [
          true,
          RequiredReadKeys<$Definition>,
        ]
      ? OmittedByReader<$K>
      : $K extends ReadKeys<$Definition> & keyof $Definition
        ? [FabricatedBy<$Extension[$K]>] extends [FabricatedBy<$Definition[$K]>]
          ? $Extension[$K]
          : `"${$K & string}" is read by a derived field, so it must keep its type`
        : $Extension[$K];
};

/**
 * Whether every derived entry of `$Definition` reading `$Key` — its own entry
 * included, which reads the version `.rebase()` replaces — can take `$Value`
 * for it. The type does not say which version each one reads, so one reading a
 * later version, whose type a `.derive()` changed, constrains it too.
 *
 * `$Key` has no `extends PropertyKey`: TypeScript 5.4 can't see that the key
 * {@link Rebase} passes satisfies it, and rejects the published declarations.
 */
type ReadersAccept<
  $Definition extends Definition,
  $Key,
  $Value,
> = false extends {
  [$R in keyof $Definition]: $Key extends keyof ReaderInput<$Definition[$R]>
    ? [$Value] extends [ReaderInput<$Definition[$R]>[$Key]]
      ? true
      : false
    : true;
}[keyof $Definition]
  ? false
  : true;

/**
 * Every key some derived entry of `$Definition` reads, its own key included.
 * Unlike {@link ReadKeys}, this reaches a hidden key a visible derived entry
 * reads, which `$Definition` itself no longer names.
 */
type InputKeys<$Definition extends Definition> = {
  [$K in keyof $Definition]: keyof ReaderInput<$Definition[$K]>;
}[keyof $Definition];

/**
 * {@link InputKeys} narrowed to those some reader must be handed, its own key
 * included, as {@link RequiredReadKeys} is for `.extend()`.
 */
type RequiredInputKeys<$Definition extends Definition> = {
  [$K in keyof $Definition]: RequiredKeys<ReaderInput<$Definition[$K]>>;
}[keyof $Definition];

/**
 * What `.rebase(...)` may take: {@link PlainFields} naming only visible keys and
 * keys a visible derived entry reads (hidden ones included), each of a type
 * every derived entry reading that key can take, and of a kind that can leave
 * it out only if none of them requires it ({@link RequiredInputKeys}).
 */
export type Rebase<
  $Definition extends Definition,
  $Rebase extends Definition,
> = {
  [$K in keyof $Rebase]: IsDerivedField<$Rebase[$K]> extends true
    ? DerivedFieldOutsideDerive
    : $K extends keyof $Definition | InputKeys<$Definition>
      ? [MayOmit<$Rebase[$K]>, $K] extends [
          true,
          RequiredInputKeys<$Definition>,
        ]
        ? OmittedByReader<$K>
        : ReadersAccept<$Definition, $K, FabricatedBy<$Rebase[$K]>> extends true
          ? $Rebase[$K]
          : `"${$K & string}" is read by a derived field, so it must keep its type`
      : `"${$K & string}" is not a field of this object`;
};

/**
 * The definition `.rebase(...)` produces. It replaces each named key's earliest
 * version, so the visible entry changes only when that was the current one:
 *
 * - not a derived entry: no `.derive()` replaced it, so it was the only version,
 *   and the rebased entry takes its place;
 * - a derived entry reading its own key: it replaced an earlier version it still
 *   reads, which is the one rebased, so it stays;
 * - any other derived entry: whether an earlier version survived depends on what
 *   else read it, which the type cannot see, so it is either.
 */
export type Rebased<
  $Definition extends Definition,
  $Rebase extends Definition,
> = {
  [$K in keyof $Definition]: $K extends keyof $Rebase
    ? IsDerivedField<$Definition[$K]> extends true
      ? $K extends keyof ReaderInput<$Definition[$K]>
        ? $Definition[$K]
        : $Definition[$K] | $Rebase[$K]
      : $Rebase[$K]
    : $Definition[$K];
};

/**
 * The kinds whose key may be absent from a fabricated object: the presence
 * wrappers `T.omittable`/`T.optional` write and the one `T.partial` does.
 */
type PresenceKind = "object.omittable" | "object.optional" | "object.partial";

/**
 * Every {@link PresenceKind} field's key, so `Fabricated` can mark exactly those
 * `?:` instead of required — matching runtime, where a field whose roll lands
 * on omission never has its key appear (`object/omittable/Fabricator.ts`,
 * `object/optional/Fabricator.ts`, and `object/Fabricator.ts`'s emission for
 * `object.partial`). `object.optional`'s `FabricatedBy` already carries `|
 * undefined` (its `Fabricated`), so combined with the `?:` here a field lands
 * on `{ a?: T | undefined }` — omitted, present-as-`undefined`, or
 * present-with-a-value.
 */
type OmittableKeys<$Definition extends Definition> = {
  [$K in keyof $Definition]: $Definition[$K] extends { [Kind]: PresenceKind }
    ? $K
    : never;
}[keyof $Definition];

export type Fabricated<
  $Definition extends Definition,
  $Bindings extends unknown[] = [],
> = Pretty<
  {
    [
      $K in Exclude<keyof $Definition, OmittableKeys<$Definition>>
    ]: FabricatedBy<$Definition[$K], $Bindings>;
  } & {
    [$K in OmittableKeys<$Definition>]?: FabricatedBy<
      $Definition[$K],
      $Bindings
    >;
  }
>;

/**
 * {@link Fabricated} with its fields in declaration order — required ones
 * first, then {@link OmittableKeys} — for the `[Produces]` brand alone, which
 * is what an editor prints for a fabricated object.
 *
 * Both maps iterate `keyof $Definition` with an `as` filter. `Fabricated` maps
 * over a key union instead (`Exclude<keyof $Definition, …>`), which takes the
 * union's order: when each string literal was first created anywhere in the
 * program. `Fabricated` cannot take this form: everywhere else it sits
 * (`Meta`'s `produce`, `.as`, a derived field's input), the `as` map stops a
 * `$Definition` of `any` relating to a generic one, and `Registry.ts`'s `make`
 * and `subset` return `Schema<any>` for exactly that. `-readonly` drops the
 * modifier the `const` type parameter puts on every definition key, which the
 * homomorphic map would otherwise copy onto the value. See AGENTS.md's "What an
 * editor prints."
 */
type Emitted<
  $Definition extends Definition,
  $Bindings extends unknown[],
> = Pretty<
  {
    -readonly [
      $K in keyof $Definition as $K extends OmittableKeys<$Definition>
        ? never
        : $K
    ]-?: FabricatedBy<$Definition[$K], $Bindings>;
  } & {
    -readonly [
      $K in keyof $Definition as $K extends OmittableKeys<$Definition>
        ? $K
        : never
    ]?: FabricatedBy<$Definition[$K], $Bindings>;
  }
>;

/**
 * The shape `.override()` accepts: every field optional, so a present key skips
 * generation for that field. A nested `object`-kind field recurses into its own
 * `Override` (deep-merge); a {@link PresenceKind} field additionally accepts
 * `Omitted`, to force that field off rather than only forcing a value on
 * (`object.optional` already accepts `undefined` via `FabricatedBy`); every
 * other field — including `object.derive` — is a full-replacement leaf, typed
 * as whatever it fabricates to (`FabricatedBy`).
 *
 * Checked via a bare structural `[Kind]`/`[Meta]` shape, never `Schema`/
 * `Fabricator` — either carries `derive`'s contravariant use of `$Definition`,
 * and referencing it here would leak that contravariance into every recursive
 * `Override` instantiation.
 */
export type Override<$Definition extends Definition> = Pretty<{
  [$K in keyof $Definition]?: $Definition[$K] extends {
    [Kind]: "object";
    [Meta]: { definition: infer $Nested extends Definition };
  }
    ? Override<$Nested>
    : $Definition[$K] extends { [Kind]: PresenceKind }
      ? FabricatedBy<$Definition[$K]> | typeof Omitted
      : FabricatedBy<$Definition[$K]>;
}>;

/**
 * `definition`/`stages` stay required regardless of `produce` — an opaque `as`
 * production layers on top rather than replacing them, so
 * `extend`/`derive`/`override` and `ToTypeBox`'s structural derivation keep
 * working, and a prior definition survives `as` for future validation of
 * `produce`.
 *
 * `stages` (`Stages.ts`) is every field entry by `.derive()` stage, one entry
 * per version of a key: stage 0 holds the `T.object(...)` fields, and each
 * `.derive()` appends a stage holding its derived fields. A derived field reads
 * each dependency from the latest stage before its own. `definition` is the
 * visible view derived from it in `Registry.ts`'s `make`: each visible key at
 * its current version. A key `stages` has and `definition` does not is hidden,
 * fabricated because a derived field reads it but never emitted: a dependency
 * `T.pick`/`T.omit` dropped, or an earlier version of a key a later `.derive()`
 * replaced. Everything that reads `definition` — the `Fabricated`/`Override`
 * types, `.override()`'s key check, `[Children]` (and so enumeration), and
 * every adapter — never sees one. Only `Constructor.ts`'s `make`,
 * `Fabricator.ts`'s `fabricate`, `recursive/Terminate.ts`, and
 * `Unique/Capacity.ts` read `stages`.
 */
export type Meta<$Definition extends Definition = Definition> = {
  definition: $Definition;
  stages: Stages;
  produce?: Produce<Fabricated<$Definition>>;
};

/**
 * What `T.pick`/`T.omit`/`T.partial` accept: an `object` Schema or a built
 * `object` Fabricator — anything already carrying this kind's `[Meta]`, the
 * same input `Registry.ts`'s `rehydrate` takes.
 */
export type Subsettable = {
  readonly [Kind]: "object";
  readonly [Meta]: Meta<any>;
};

export type DefinitionOf<$Source extends Subsettable> =
  $Source[typeof Meta]["definition"];

/**
 * What `T.partial` makes of one named entry: `object.partial` around it, unless
 * it is already a {@link PresenceKind}, which `partialize` (`Registry.ts`)
 * leaves as it is. Per entry rather than over the whole definition, so
 * `partial/Registry.ts` can write the map inline and an editor prints the
 * fields rather than this name — see AGENTS.md's "What an editor prints."
 */
export type Partialized<$Entry extends AnySchema> = $Entry extends {
  [Kind]: PresenceKind;
}
  ? $Entry
  : PartialSchema<$Entry>;

export interface Core<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "object";
  [Meta]: Meta<$Definition>;
  bindings?: unknown[];
  /** {@link Emitted}, not {@link Fabricated}: see that type. */
  readonly [Produces]?: Produced<
    Emitted<$Definition, NonNullable<this["bindings"]>>
  >;
  readonly [Adaptation]?: $Adaptations;
}
