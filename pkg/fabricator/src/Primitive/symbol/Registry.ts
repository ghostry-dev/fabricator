import {
  Adaptation,
  Kind,
  Meta,
  Produces,
  type Produced,
} from "../../Types.ts";
import { Schema, type SymbolSchema } from "./Schema.ts";
import type { Fabricated } from "./Types.ts";

/**
 * `T.symbol`: a `symbol` schema that is still a builder, named for the reason
 * `number/Registry.ts`'s `NumberRegistry` is.
 */
type SymbolRegistry = SymbolSchema<{}> & {
  keyed: (key: string) => SymbolSchema<{ key: string }>;
};

/**
 * A function, not the Schema itself: `Schema/Registry.ts` installs it as the
 * `T.symbol` getter, so every read is a distinct Schema — see AGENTS.md's
 * "Registry entries are getters."
 */
function registry(): SymbolRegistry {
  return {
    /**
     * Keep `[Produces]` and `[Adaptation]` assigned here — see AGENTS.md's
     * "declaration-emit trap." Both are optional and symbol-keyed, so this
     * top-level spread is the one place declaration emit needs them actually
     * written to have a name to print.
     */
    ...Schema({
      [Kind]: "symbol",
      [Meta]: {},
      [Produces]: undefined as unknown as Produced<Fabricated>,
      [Adaptation]: undefined as unknown as {},
    }),

    keyed: (key: string) => {
      return Schema({ [Kind]: "symbol", [Meta]: { key } });
    },
  };
}

export default registry;
