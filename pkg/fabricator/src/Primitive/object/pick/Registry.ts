import { subset } from "../Registry.ts";
import type { ObjectSchema } from "../Schema.ts";
import type { DefinitionOf, Subsettable } from "../Types.ts";

/**
 * `T.pick(source, keys)`: an `object` Schema with only `keys`, in source order.
 * Not a kind — the result is an ordinary `object` Schema. See `subset` in
 * `object/Registry.ts` for what is kept, hidden, and dropped.
 */
export default function pick<
  $Source extends Subsettable,
  const $Keys extends ReadonlyArray<keyof DefinitionOf<$Source> & string>,
>(
  source: $Source,
  keys: $Keys,
): ObjectSchema<{
  [
    $K in keyof DefinitionOf<$Source> as $K extends $Keys[number] ? $K : never
  ]: DefinitionOf<$Source>[$K];
}> {
  return subset(source, keys, "pick");
}
