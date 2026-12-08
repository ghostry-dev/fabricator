import { Kind, Meta } from "../../Types.ts";
import { Schema, type NullSchema } from "./Schema.ts";

/**
 * A function, not the Schema itself: `Schema/Registry.ts` installs it as the
 * `T.null` getter, so every read is a distinct Schema — see AGENTS.md's
 * "Registry entries are getters."
 */
function registry(): NullSchema {
  return Schema({ [Kind]: "null", [Meta]: {} });
}

export default registry;
