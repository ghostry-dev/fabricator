import { partialize } from "../Registry.ts";
import type { ObjectSchema } from "../Schema.ts";
import type { DefinitionOf, Partialized, Subsettable } from "../Types.ts";

/**
 * `T.partial(source, keys?)`: an `object` Schema whose named keys — every
 * visible key when `keys` is left out — may be absent from what it fabricates.
 * Not a builder of the `object.partial` kind on its own: like
 * `T.pick`/`T.omit`, the result is an ordinary `object` Schema, each named
 * field wrapped where it stands. See `partialize` in `object/Registry.ts` for
 * what is wrapped, kept, and dropped.
 */
export default function partial<
  $Source extends Subsettable,
  const $Keys extends ReadonlyArray<keyof DefinitionOf<$Source> & string> =
    ReadonlyArray<keyof DefinitionOf<$Source> & string>,
>(
  source: $Source,
  keys?: $Keys,
): ObjectSchema<{
  [$K in keyof DefinitionOf<$Source>]: $K extends $Keys[number]
    ? Partialized<DefinitionOf<$Source>[$K]>
    : DefinitionOf<$Source>[$K];
}> {
  return partialize(source, keys);
}
