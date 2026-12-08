import type { AdaptationsOf } from "../../Adapter/Types.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { Kind, Meta, type Adaptation } from "../../Types.ts";
import { type AlwaysSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta, Value } from "./Types.ts";

export type Fabrication<$Fabricator extends AlwaysFabricator> =
  $Fabricator extends AlwaysFabricator<infer $Schema>
    ? Fabricated<$Schema[typeof Meta]["value"]>
    : never;

export type AlwaysFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated<$Schema[typeof Meta]["value"]>> & {
  [Kind]: "always";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: AlwaysSchema<$Schema[typeof Meta]["value"], AdaptationsOf<$Schema>>;
};

export function Fabricator<$Value extends Value>(
  context: FabricatorContext<AlwaysSchema<$Value>>,
): AlwaysFabricator<AlwaysSchema<$Value>> {
  const { schema, trace } = context;
  const { value } = schema[Meta];
  return {
    [Kind]: "always",
    [Meta]: schema[Meta],
    trace,
    fabricate: () => value,
    schema,
  };
}
