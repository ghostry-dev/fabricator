import { FabricatorError } from "../../../Error/index.ts";
import { Kind, Meta } from "../../../Types.ts";
import type { Definition, Fabricated } from "../Types.ts";
import { Schema, type Computer, type Narrowed } from "./Schema.ts";
import type { Resolved, Source } from "./Types.ts";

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
      ): Schema<$Fabricated, $Source> =>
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
          ): Schema<$Narrowed, $Source> =>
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
