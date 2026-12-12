import { toSchema } from "../../Schema/Core.ts";
import { Kind, Meta } from "../../Types.ts";
import { Schema, type WidenSchema } from "./Schema.ts";
import type { Definition, Source, Widens } from "./Types.ts";

/**
 * What `T.widen(definition)` returns: not yet a Schema — `.to(to)` names the
 * wider type and produces one, the same split as `T.compute(to).from([...])`.
 *
 * It lives here rather than in `Schema.ts` because it names the `<Kind>Schema`
 * alias through an import: an editor then prints only the arguments written
 * here, not every default — see AGENTS.md's "What an editor prints."
 */
export type Widener<$Definition extends Definition> = {
  /**
   * Declare the type the value is typed, overridden, and adapted as: a schema,
   * or a bare builder such as `T.string`. Every value the widened schema
   * fabricates must be one `to` declares, or this call fails to compile and
   * names both types.
   *
   * The check is the `this` parameter, as `.satisfies` checks, not an
   * intersection on `to`: `$To` inferred through `$To & Widens<…>` loses its
   * alias, so `T.number` would print as its expanded intersection rather than
   * `NumberRegistry`. `NoInfer`, so the check is never an inference site.
   */
  to<const $To extends Source>(
    this: NoInfer<Widens<$Definition, $To>>,
    to: $To,
  ): WidenSchema<$Definition, $To>;
};

export default function <const $Definition extends Definition>(
  definition: $Definition,
): Widener<$Definition> {
  const normalized = toSchema(definition) as $Definition;

  return {
    to: <const $To extends Source>(to: $To): WidenSchema<$Definition, $To> =>
      Schema({ [Kind]: "widen", [Meta]: { definition: normalized, to } }),
  };
}
