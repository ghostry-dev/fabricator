import { toSchema } from "../../Schema/Core.ts";
import { Kind, Meta } from "../../Types.ts";
import type { ProduceContext } from "../../Random/Types.ts";
import type * as tuple from "../tuple/Types.ts";
import { Schema, type ComputeSchema } from "./Schema.ts";
import type { From, Resolved, Source } from "./Types.ts";

/**
 * What `T.compute(to)` returns: not yet a Schema — `.from([...])` names the
 * inputs and `.as(resolve)` produces one, the same chain as a derived field's
 * `derive(source).from([...]).as(resolve)`. `.from` is required, since a
 * compute with no inputs is `to.as(produce)`. There is no re-`.as()` on the
 * Schema; the resolver fully determines production.
 *
 * It lives here rather than in `Schema.ts` because it names the `<Kind>Schema`
 * alias through an import: an editor then prints only the arguments written
 * here, not every default — see AGENTS.md's "What an editor prints."
 */
export type Computer<$To extends Source> = {
  /**
   * Declare the schemas whose fabricated values the result is computed from,
   * each fabricated independently like a `T.tuple` slot.
   */
  from: <const $From extends From>(
    from: $From,
  ) => {
    /**
     * Supply the function that turns `from`'s fabricated values into the result
     * `to` names. `values` is the positional tuple of those values; `context`
     * is this node's own `{ random, clock }`, so any extra draw still replays
     * under a salt.
     */
    as: (
      resolve: (
        values: tuple.Fabricated<$From>,
        context: ProduceContext,
      ) => NoInfer<Resolved<$To>>,
    ) => ComputeSchema<$From, $To>;
  };
};

export default function <const $To extends Source>(to: $To): Computer<$To> {
  return {
    from: <const $From extends From>(from: $From) => {
      /**
       * `.map()` itself only returns `Array<...>`, not the tuple-preserving
       * `$From` — the `as unknown as $From` hop is safe because the runtime
       * shape (one normalized schema per input position, same order) already
       * matches it exactly; only `.map()`'s own generic signature is too loose
       * to say so (same trick `tuple/Registry.ts` and `choice/Registry.ts`'s
       * `weighted` use).
       */
      const normalized = from.map((item) => toSchema(item)) as unknown as $From;

      return {
        as: (
          resolve: (
            values: tuple.Fabricated<$From>,
            context: ProduceContext,
          ) => NoInfer<Resolved<$To>>,
        ): ComputeSchema<$From, $To> =>
          Schema({
            [Kind]: "compute",
            [Meta]: { from: normalized, to, resolve },
          }),
      };
    },
  };
}
