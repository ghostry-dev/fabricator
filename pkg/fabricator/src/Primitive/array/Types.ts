import type { Adaptations } from "../../Adapter/Types.ts";
import type {
  AdmittedEnds,
  InputAdmittedEnds,
  InputLength,
  Length,
} from "../../Bound.ts";
import type { Produce } from "../../Random/Types.ts";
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
import type { Redraws } from "../../Unique/Strategy.ts";

export type Definition = AnySchema;

export type Fabricated<
  $Definition extends Definition,
  $Bindings extends unknown[] = [],
> = Array<FabricatedBy<$Definition, $Bindings>>;

export type InputWhereby = { length: InputLength };

/** `T.unique.array`'s `.whereby`: the same `length`, plus {@link Redraws}. */
export type InputUniqueWhereby = InputWhereby & Redraws;

export type Whereby = { length: Length; redraws?: number | undefined };

/**
 * `.admits(...)`'s input: the length an adapter states, widening what `whereby`
 * draws. An end is replaced, `Infinity` (or `-Infinity` for `min`) states no
 * limit, and an omitted end keeps what is admitted already.
 */
export type InputAdmits = { length?: InputAdmittedEnds<number> | undefined };

/**
 * `[Meta].admits`, set only by `.admits(...)` and complete once set: an absent
 * end states no limit (`Admits.ts`'s `toAdmits`).
 */
export type Admits = { length: AdmittedEnds<number> };

/**
 * `T.unique.array`'s marker on `[Meta]`: members are distinct within each
 * fabricated array. `by` projects a member to what must be distinct, and is
 * typed to the element at the builder (`Registry.ts`'s `unique`); stored here
 * as `any` so `Meta` stays covariant in `$Definition`.
 */
export type Unique = { by?: ((element: any) => unknown) | undefined };

/**
 * `whereby` (a length spec — no natural bound to fuzz to, so unlike
 * `number`/`date` there's no bare form), optionally overridden by an opaque
 * `as` production, carried alongside `whereby` rather than replacing it (when
 * `whereby` was already set) so a prior length spec survives `as` for future
 * validation. `definition` stays required regardless — it's known at
 * `T.array(...)` call time and describes the element shape TypeBox derives
 * either way.
 */
export type Meta<$Definition extends Definition = Definition> =
  | {
      definition: $Definition;
      whereby: Whereby;
      unique?: Unique;
      admits?: Admits | undefined;
      produce?: never;
    }
  | {
      definition: $Definition;
      whereby?: Whereby;
      unique?: Unique;
      admits?: Admits | undefined;
      produce: Produce<Fabricated<$Definition>>;
    };

/**
 * {@link Fabricated} for `Core`'s `[Produces]` brand, which is what an editor
 * prints for a fabricated array. Naming `Fabricated` there would print a field
 * as `Fabricated<Schema<…>, …>` instead of `string[]`: an editor prints an
 * alias by name, and a resolved conditional type by its result, so the
 * always-true condition here is what keeps this name off the value.
 *
 * Not written out in `Core` the way the presence wrappers write their unions
 * (`nullable/Types.ts`'s `Core`): an `Array<…>` resolves its element lazily
 * only inside a type alias, and `T.array(self)` needs that to close its fixed
 * point (`recursive/Types.ts`'s `RecursiveValue`). See AGENTS.md's "What an
 * editor prints."
 */
type Emitted<$Definition extends Definition, $Bindings extends unknown[]> = [
  $Definition,
] extends [unknown]
  ? Array<FabricatedBy<$Definition, $Bindings>>
  : never;

export interface Core<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "array";
  [Meta]: Meta<$Definition>;
  bindings?: unknown[];
  /** {@link Emitted}, not {@link Fabricated}: see that type. */
  readonly [Produces]?: Produced<
    Emitted<$Definition, NonNullable<this["bindings"]>>
  >;
  readonly [Adaptation]?: $Adaptations;
}
