import { FabricatorError } from "../../../Error/index.ts";
import { Kind, Meta } from "../../../Types.ts";
import type { Definition, Fabricated } from "../Types.ts";
import type { Pretty } from "../../../Utility/Types.ts";
import type * as object from "../Types.ts";
import { Schema, type ComputeSchema } from "./Schema.ts";
import type { Resolved, Source } from "./Types.ts";

/**
 * The fields a `.from([...])` resolver is handed: only the named ones, each
 * keeping its own `?:` (an omittable, optional, or `T.partial` dependency may
 * be absent).
 */
export type Narrowed<
  $Definition extends object.Definition,
  $Keys extends keyof $Definition,
> = Pretty<
  Pick<
    object.Fabricated<$Definition>,
    $Keys & keyof object.Fabricated<$Definition>
  >
>;

/**
 * The `compute` a `.refine()` callback receives.
 *
 * It lives here rather than in `Schema.ts` because it names the `<Kind>Schema`
 * alias through an import: an editor then prints only the arguments written
 * here, not every default — see AGENTS.md's "What an editor prints."
 */
export type Computer<$Definition extends object.Definition> = <
  const $Source extends Source,
>(
  source: $Source,
) => {
  /**
   * Resolve against the whole object fabricated so far. The field depends on
   * every field of this `.refine()` stage's base, so `T.pick`/`T.omit` keep all
   * of them fabricated when this field is kept.
   */
  as: (
    resolve: (params: {
      fabricated: object.Fabricated<$Definition>;
    }) => NoInfer<Resolved<$Source>>,
  ) => ComputeSchema<object.Fabricated<$Definition>, $Source>;

  /**
   * Declare the fields this one reads. The resolver is handed only those, and
   * they are all `T.pick`/`T.omit` keep fabricated when this field is kept.
   */
  from: <const $Keys extends ReadonlyArray<keyof $Definition & string>>(
    keys: $Keys,
  ) => {
    as: (
      resolve: (params: {
        fabricated: Narrowed<$Definition, $Keys[number]>;
      }) => NoInfer<Resolved<$Source>>,
    ) => ComputeSchema<Narrowed<$Definition, $Keys[number]>, $Source>;
  };
};

/**
 * `base` is the keys of the `.refine()` stage's base definition — what a plain
 * `.as` resolver depends on, and what `.from([...])` may name. Checked at
 * runtime as well as by type, since a cast or a built Fabricator's widened type
 * can reach `.from` with a key the base never had.
 *
 * `partial` is the keys of `base` that `T.partial` made optional. A field
 * minted here reads those as they are emitted (`Types.ts`'s `emitted`), which
 * is what its type, `Fabricated` of the base, says it is handed.
 */
function make<$Definition extends Definition>(
  base: ReadonlyArray<string>,
  partial: ReadonlyArray<string>,
): Computer<$Definition> {
  const meta = (dependencies: ReadonlyArray<string>) => {
    const emitted = dependencies.filter((key) => partial.includes(key));
    return { dependencies, ...(emitted.length > 0 ? { emitted } : undefined) };
  };

  return <const $Source extends Source>(source: $Source) => {
    type $Fabricated = Fabricated<$Definition>;

    return {
      as: (
        resolve: (params: {
          fabricated: $Fabricated;
        }) => NoInfer<Resolved<$Source>>,
      ): ComputeSchema<$Fabricated, $Source> =>
        Schema({
          [Kind]: "object.compute",
          [Meta]: { source, resolve, ...meta(base) },
        }),

      from: <const $Keys extends ReadonlyArray<keyof $Definition & string>>(
        keys: $Keys,
      ) => {
        for (const key of keys) {
          if (!base.includes(key)) {
            throw new FabricatorError.UnknownFieldError(
              key,
              base,
              "compute from",
            );
          }
        }

        type $Narrowed = Narrowed<$Definition, $Keys[number]>;

        return {
          as: (
            resolve: (params: {
              fabricated: $Narrowed;
            }) => NoInfer<Resolved<$Source>>,
          ): ComputeSchema<$Narrowed, $Source> =>
            Schema({
              [Kind]: "object.compute",
              [Meta]: { source, resolve, ...meta(keys) },
            }),
        };
      },
    };
  };
}

export default make;
