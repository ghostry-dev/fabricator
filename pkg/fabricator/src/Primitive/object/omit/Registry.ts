import { subset } from "../Registry.ts";
import type { ObjectSchema } from "../Schema.ts";
import type { DefinitionOf, Subsettable } from "../Types.ts";

/**
 * `T.omit(source, keys)`: an `object` Schema without `keys`. `T.pick`'s
 * inverse, and not a kind either — see `subset` in `object/Registry.ts`.
 */
export default function omit<
  $Source extends Subsettable,
  const $Keys extends ReadonlyArray<keyof DefinitionOf<$Source> & string>,
>(
  source: $Source,
  keys: $Keys,
): ObjectSchema<{
  [
    $K in keyof DefinitionOf<$Source> as $K extends $Keys[number] ? never : $K
  ]: DefinitionOf<$Source>[$K];
}> {
  return subset(source, keys, "omit");
}
