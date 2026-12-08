import type { AdaptationsOf } from "../../Adapter/Types.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type NullSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<_ extends NullFabricator> = Fabricated;

export type NullFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated> & {
  [Kind]: "null";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: NullSchema<AdaptationsOf<$Schema>>;
};

export function Fabricator(
  context: FabricatorContext<NullSchema>,
): NullFabricator {
  const { schema, trace } = context;
  const rehydrated = Schema(schema);
  return {
    [Kind]: "null",
    [Meta]: schema[Meta],
    trace,
    fabricate: () => null,
    schema: rehydrated,
  };
}
