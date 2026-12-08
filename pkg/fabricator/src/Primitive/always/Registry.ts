import { Kind, Meta } from "../../Types.ts";
import { Schema, type AlwaysSchema } from "./Schema.ts";
import type { Value } from "./Types.ts";

export default function <const $Value extends Value>(
  value: $Value,
): AlwaysSchema<$Value> {
  return Schema({ [Kind]: "always", [Meta]: { value } });
}
