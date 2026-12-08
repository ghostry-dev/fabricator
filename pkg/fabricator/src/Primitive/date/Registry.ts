import {
  assertNonemptyDiscrete,
  epochBound,
  toDateBound,
} from "../../Bound.ts";
import {
  Adaptation,
  Kind,
  Meta,
  Produces,
  type Produced,
} from "../../Types.ts";
import { toRedraws, type Redraws } from "../../Unique/Strategy.ts";
import { unboundedEpoch } from "./Defaults.ts";
import { Schema, type DateSchema } from "./Schema.ts";
import type {
  Fabricated,
  InputFutureWhereby,
  InputPastWhereby,
  InputUniqueFutureWhereby,
  InputUniquePastWhereby,
  InputUniqueWhereby,
  InputWhereby,
  Whereby,
} from "./Types.ts";

/**
 * `T.date`: a `date` schema that is still a builder. Named, as each of its
 * nested registries is, so a field holding one prints as this name rather than
 * as an expanded intersection — see AGENTS.md's "What an editor prints."
 */
type DateRegistry = DateSchema<{}> & {
  /**
   * A `Date` drawn from `[min, max]`. Either end may be omitted: `min` defaults
   * to the earliest representable instant and `max` to the latest. Pass a
   * `distribution` to shape how values cluster within the range; without one,
   * every instant is equally likely.
   */
  whereby: (whereby: InputWhereby) => DateSchema<{ whereby: Whereby }>;

  /**
   * Any `Date` from the earliest representable instant up to the present
   * moment.
   */
  past: PastDateRegistry;

  /** Any `Date` from the present moment up to the latest representable instant. */
  future: FutureDateRegistry;
};

/** `T.date.past`. */
type PastDateRegistry = DateSchema<{ mode: "past" }> & {
  /**
   * A past `Date` drawn from `[min, now]`. `min` defaults to the earliest
   * representable instant. The implicit `now` end stays inclusive. Pass a
   * `distribution` to shape how values cluster within the range; without one,
   * every instant is equally likely.
   */
  whereby: (
    whereby: InputPastWhereby,
  ) => DateSchema<{ mode: "past"; whereby: Whereby }>;
};

/** `T.date.future`. */
type FutureDateRegistry = DateSchema<{ mode: "future" }> & {
  /**
   * A future `Date` drawn from `[now, max]`. `max` defaults to the latest
   * representable instant. The implicit `now` end stays inclusive. Pass a
   * `distribution` to shape how values cluster within the range; without one,
   * every instant is equally likely.
   */
  whereby: (
    whereby: InputFutureWhereby,
  ) => DateSchema<{ mode: "future"; whereby: Whereby }>;
};

/**
 * A function, not the Schema itself: `Schema/Registry.ts` installs it as the
 * `T.date` getter, so every read is a distinct Schema. `past` and `future` are
 * getters for the same reason — see AGENTS.md's "Registry entries are
 * getters."
 */
function registry(): DateRegistry {
  return {
    /**
     * Keep `[Produces]` and `[Adaptation]` assigned here — see AGENTS.md's
     * "declaration-emit trap." Both are optional and symbol-keyed, so this
     * top-level spread is the one place declaration emit needs them actually
     * written to have a name to print.
     */
    ...Schema({
      [Kind]: "date",
      [Meta]: {},
      [Produces]: undefined as unknown as Produced<Fabricated>,
      [Adaptation]: undefined as unknown as {},
    }),

    whereby: (whereby: InputWhereby) =>
      Schema({
        [Kind]: "date",
        [Meta]: { whereby: toCheckedWhereby("T.date.whereby", whereby) },
      }),

    get past() {
      return {
        ...Schema({ [Kind]: "date", [Meta]: { mode: "past" } }),

        whereby: (whereby: InputPastWhereby) =>
          Schema({
            [Kind]: "date",
            [Meta]: {
              mode: "past",
              whereby: toWhereby("T.date.past.whereby", whereby),
            },
          }),
      };
    },

    get future() {
      return {
        ...Schema({ [Kind]: "date", [Meta]: { mode: "future" } }),

        whereby: (whereby: InputFutureWhereby) =>
          Schema({
            [Kind]: "date",
            [Meta]: {
              mode: "future",
              whereby: toWhereby("T.date.future.whereby", whereby),
            },
          }),
      };
    },
  };
}

export default registry;

/** `T.unique.date`, named for the reason {@link DateRegistry} is. */
type UniqueDateRegistry = DateSchema<{ unique: true }> & {
  /**
   * A `Date` the built Fabricator never repeats, drawn from `[min, max]` like
   * `T.date.whereby`. Instants are whole milliseconds, so a uniform range is
   * drawn as a random permutation of them: every instant exactly once, then
   * `UniqueExhaustedError`. A skewed range is tracked instead, still exhausting
   * exactly; `redraws` raises the cap on consecutive repeats its rarest
   * instants can need.
   */
  whereby: (
    whereby: InputUniqueWhereby,
  ) => DateSchema<{ unique: true; whereby: Whereby }>;

  /** A past `Date` the built Fabricator never repeats. */
  past: UniquePastDateRegistry;

  /** A future `Date` the built Fabricator never repeats. */
  future: UniqueFutureDateRegistry;
};

/** `T.unique.date.past`. */
type UniquePastDateRegistry = DateSchema<{ mode: "past"; unique: true }> & {
  whereby: (
    whereby: InputUniquePastWhereby,
  ) => DateSchema<{ mode: "past"; unique: true; whereby: Whereby }>;
};

/** `T.unique.date.future`. */
type UniqueFutureDateRegistry = DateSchema<{ mode: "future"; unique: true }> & {
  whereby: (
    whereby: InputUniqueFutureWhereby,
  ) => DateSchema<{ mode: "future"; unique: true; whereby: Whereby }>;
};

/**
 * `T.unique.date`, assembled into the namespace by `Primitive/unique`, which
 * installs it as a getter for the same reason `T.date` is one. `past` and
 * `future` are getters here too.
 */
export function unique(): UniqueDateRegistry {
  return {
    /** See {@link registry} on why both are assigned. */
    ...Schema({
      [Kind]: "date",
      [Meta]: { unique: true },
      [Produces]: undefined as unknown as Produced<Fabricated>,
      [Adaptation]: undefined as unknown as {},
    }),

    whereby: (whereby: InputUniqueWhereby) =>
      Schema({
        [Kind]: "date",
        [Meta]: {
          unique: true,
          whereby: withRedraws(
            "T.unique.date.whereby",
            toCheckedWhereby("T.unique.date.whereby", whereby),
            whereby,
          ),
        },
      }),

    get past() {
      return {
        ...Schema({ [Kind]: "date", [Meta]: { mode: "past", unique: true } }),

        whereby: (whereby: InputUniquePastWhereby) =>
          Schema({
            [Kind]: "date",
            [Meta]: {
              mode: "past",
              unique: true,
              whereby: withRedraws(
                "T.unique.date.past.whereby",
                toWhereby("T.unique.date.past.whereby", whereby),
                whereby,
              ),
            },
          }),
      };
    },

    get future() {
      return {
        ...Schema({ [Kind]: "date", [Meta]: { mode: "future", unique: true } }),

        whereby: (whereby: InputUniqueFutureWhereby) =>
          Schema({
            [Kind]: "date",
            [Meta]: {
              mode: "future",
              unique: true,
              whereby: withRedraws(
                "T.unique.date.future.whereby",
                toWhereby("T.unique.date.future.whereby", whereby),
                whereby,
              ),
            },
          }),
      };
    },
  };
}

/**
 * `toWhereby` plus the emptiness check a bare `whereby` gets. `Date` stores a
 * whole millisecond (`TimeClip`). Exclusive ends are empty exactly when no
 * integer ms remains, not when no float sits between the stated instants — `new
 * Date` would collapse those floats back onto the excluded endpoint. An omitted
 * end is judged against the fabricate-time cap, so a one-sided exclusive end
 * that leaves no instant still fails here, not at `new Fabricator(...)`.
 */
function toCheckedWhereby(label: string, input: InputWhereby): Whereby {
  const converted = toWhereby(label, input);

  assertNonemptyDiscrete(
    label,
    converted.min ? epochBound(converted.min) : unboundedEpoch.min,
    converted.max ? epochBound(converted.max) : unboundedEpoch.max,
  );

  return converted;
}

function withRedraws(label: string, whereby: Whereby, input: Redraws): Whereby {
  const redraws = toRedraws(label, input.redraws);
  return redraws === undefined ? whereby : { ...whereby, redraws };
}

/**
 * Conversion only. Emptiness is checked by the bare `whereby` alone: `past` and
 * `future` close their range against the clock, which is not known until
 * `Fabricator.ts` builds them.
 */
function toWhereby(label: string, input: InputWhereby): Whereby {
  const min =
    input.min === undefined ? undefined : toDateBound(label, "min", input.min);
  const max =
    input.max === undefined ? undefined : toDateBound(label, "max", input.max);

  return input.distribution === undefined
    ? { min, max }
    : { min, max, distribution: input.distribution };
}
