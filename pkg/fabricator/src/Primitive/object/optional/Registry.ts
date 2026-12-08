import { toSchema } from "../../../Schema/Core.ts";
import { Kind, Meta } from "../../../Types.ts";
import { Schema, type OptionalSchema } from "./Schema.ts";
import type { Definition } from "./Types.ts";

export default function <const $Definition extends Definition>(
  definition: $Definition,
): OptionalSchema<$Definition> {
  const normalized = toSchema(definition) as $Definition;
  return Schema({
    [Kind]: "object.optional",
    [Meta]: { definition: normalized },
  });
}
