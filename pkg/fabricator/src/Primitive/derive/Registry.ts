import { toSchema } from "../../Schema/Core.ts";
import { Kind, Meta } from "../../Types.ts";
import type { ProduceContext } from "../../Random/Types.ts";
import type * as tuple from "../tuple/Types.ts";
import { Schema, type DeriveSchema } from "./Schema.ts";
import type { From, Resolved, Source } from "./Types.ts";

/**
 * What `T.derive({ to, from })` returns: not yet a Schema — `.as(resolve)` is
 * what produces one, matching `compute(source).as(resolve)`. There is no
 * re-`.as()` on the Schema; the resolver fully determines production.
 *
 * It lives here rather than in `Schema.ts` because it names the `<Kind>Schema`
 * alias through an import: an editor then prints only the arguments written
 * here, not every default — see AGENTS.md's "What an editor prints."
 */
export type Deriver<$From extends From, $To extends Source> = {
  /**
   * Supply the function that turns `from`'s fabricated values into the result
   * `to` names. `values` is the positional tuple of those values; `context` is
   * this node's own `{ random, clock }`, so any extra draw still replays under
   * a salt.
   */
  as: (
    resolve: (
      values: tuple.Fabricated<$From>,
      context: ProduceContext,
    ) => NoInfer<Resolved<$To>>,
  ) => DeriveSchema<$From, $To>;
};

export default function <const $From extends From, const $To extends Source>({
  to,
  from,
}: {
  to: $To;
  from: $From;
}): Deriver<$From, $To> {
  /**
   * `.map()` itself only returns `Array<...>`, not the tuple-preserving `$From`
   * — the `as unknown as $From` hop is safe because the runtime shape (one
   * normalized schema per input position, same order) already matches it
   * exactly; only `.map()`'s own generic signature is too loose to say so (same
   * trick `tuple/Registry.ts` and `choice/Registry.ts`'s `weighted` use).
   */
  const normalized = from.map((item) => toSchema(item)) as unknown as $From;

  return {
    as: (resolve): DeriveSchema<$From, $To> =>
      Schema({ [Kind]: "derive", [Meta]: { from: normalized, to, resolve } }),
  };
}
