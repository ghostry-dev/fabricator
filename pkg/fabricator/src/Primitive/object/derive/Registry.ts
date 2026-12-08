import { FabricatorError } from "../../../Error/index.ts";
import { Kind, Meta } from "../../../Types.ts";
import type { Definition } from "../Types.ts";
import type * as object from "../Types.ts";
import { Schema, type DeriveSchema } from "./Schema.ts";
import type { Resolved, Source } from "./Types.ts";

/**
 * What a derived field's resolver is handed: only the fields `.from([...])`
 * names, each keeping its own `?:` (an omittable, optional, or `T.partial`
 * dependency may be absent). Filtered from `keyof` with `as` rather than
 * `Pick`ed, so it prints in the object's order rather than the order of the key
 * union — see AGENTS.md's "What an editor prints."
 */
export type Narrowed<
  $Definition extends object.Definition,
  $Keys extends keyof $Definition,
> = {
  [
    $K in keyof object.Fabricated<$Definition> as $K extends $Keys ? $K : never
  ]: object.Fabricated<$Definition>[$K];
} & {};

/**
 * The `derive` a `.derive()` callback receives. `.from([...])` is required, so
 * every derived field names what it reads, and `T.pick`/`T.omit` keep exactly
 * those fields fabricated when it is kept.
 *
 * It lives here rather than in `Schema.ts` because it names the `<Kind>Schema`
 * alias through an import: an editor then prints only the arguments written
 * here, not every default — see AGENTS.md's "What an editor prints."
 */
export type FieldDeriver<$Definition extends object.Definition> = <
  const $Source extends Source,
>(
  source: $Source,
) => {
  /**
   * Declare the fields this one reads. The resolver is handed those fields of
   * the object fabricated so far, by name.
   */
  from: <const $Keys extends ReadonlyArray<keyof $Definition & string>>(
    keys: $Keys,
  ) => {
    as: (
      resolve: (
        input: Narrowed<$Definition, $Keys[number]>,
      ) => NoInfer<Resolved<$Source>>,
    ) => DeriveSchema<Narrowed<$Definition, $Keys[number]>, $Source>;
  };
};

/**
 * `base` is the keys of the `.derive()` stage's base definition — what
 * `.from([...])` may name. Checked at runtime as well as by type, since a cast
 * or a built Fabricator's widened type can reach `.from` with a key the base
 * never had.
 *
 * `partial` is the keys of `base` that `T.partial` made optional. A field
 * minted here reads those as they are emitted (`Types.ts`'s `emitted`), which
 * is what its type, `Fabricated` of the base, says it is handed.
 */
function make<$Definition extends Definition>(
  base: ReadonlyArray<string>,
  partial: ReadonlyArray<string>,
): FieldDeriver<$Definition> {
  return <const $Source extends Source>(source: $Source) => ({
    from: <const $Keys extends ReadonlyArray<keyof $Definition & string>>(
      keys: $Keys,
    ) => {
      for (const key of keys) {
        if (!base.includes(key)) {
          throw new FabricatorError.UnknownFieldError(key, base, "derive from");
        }
      }

      const emitted = keys.filter((key) => partial.includes(key));
      type $Narrowed = Narrowed<$Definition, $Keys[number]>;

      return {
        as: (
          resolve: (input: $Narrowed) => NoInfer<Resolved<$Source>>,
        ): DeriveSchema<$Narrowed, $Source> =>
          Schema({
            [Kind]: "object.derive",
            [Meta]: {
              source,
              resolve,
              dependencies: keys,
              ...(emitted.length > 0 ? { emitted } : undefined),
            },
          }),
      };
    },
  });
}

export default make;
