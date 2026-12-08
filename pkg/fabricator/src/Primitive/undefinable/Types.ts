import type { Adaptations } from "../../Adapter/Types.ts";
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

/** The wrapped schema — the value type produced when the roll isn't `undefined`. */
export type Definition = AnySchema;

export type Fabricated<
  $Definition extends Definition,
  $Bindings extends unknown[] = [],
> = FabricatedBy<$Definition, $Bindings> | undefined;

export type { Outcome } from "./Outcomes.ts";

/**
 * Relative weights for `.weighted(...)`, keyed by `Outcome`. Keys optional — an
 * omitted key falls back to baseline `1`, the same weight the 50/50 split
 * already uses. Values are relative, exactly like `weighted()`
 * (`Distribution/index.ts`) — they need not sum to one, and are fed to
 * `weighted()` unchanged alongside each unspecified key's baseline `1`.
 *
 * Specifying one outcome's weight shifts the _other_ outcome's resulting
 * probability too, even though its weight stays at `1` — its share of the total
 * still moves, since the total changed. `.weighted({ undefined: 0.1 })` is not
 * "10% undefined, 90% present" — with `value` at default `1`, the split is `0.1
 * / 1.1 ≈ 9.1%` undefined, `≈90.9%` value. No independent "absolute
 * probability" mode; weights are only meaningful relative to the full set in
 * play.
 */
export type Weights =
  | { undefined: number; value?: number | undefined }
  | { undefined?: number | undefined; value: number };

/**
 * `definition` stays required regardless of `produce` — an opaque `as`
 * production layers on top rather than replacing it, so a prior definition
 * survives `as` for future validation of `produce` (and so `ToTypeBox`'s
 * structural derivation of the wrapped shape keeps working either way).
 */
export type Meta<$Definition extends Definition = Definition> = {
  definition: $Definition;
  produce?: Produce<Fabricated<$Definition>>;
  weights?: Weights;
};

export interface Core<
  $Definition extends Definition = Definition,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "undefinable";
  [Meta]: Meta<$Definition>;
  bindings?: unknown[];
  /**
   * {@link Fabricated}, written out so an editor prints `string | undefined`
   * rather than this kind's alias — see AGENTS.md's "What an editor prints."
   */
  readonly [Produces]?: Produced<
    FabricatedBy<$Definition, NonNullable<this["bindings"]>> | undefined
  >;
  readonly [Adaptation]?: $Adaptations;
}
