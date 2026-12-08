import type { AdaptationsOf } from "../../Adapter/Types.ts";
import { weighted } from "../../Distribution/index.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import { Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type BooleanSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<_ extends BooleanFabricator> = Fabricated;

export type BooleanFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated> & {
  [Kind]: "boolean";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: BooleanSchema<$Schema[typeof Meta], AdaptationsOf<$Schema>>;
};

export function Fabricator(
  context: FabricatorContext<BooleanSchema>,
): BooleanFabricator {
  const { schema, algorithm, trace } = context;
  const meta = schema[Meta];
  const rehydrated = Schema(schema);

  if (meta.produce) {
    const stream = toStreamFromTrace(algorithm, trace);
    const produce = meta.produce;

    return {
      [Kind]: "boolean",
      [Meta]: meta,
      trace,
      fabricate: () => produce({ random: stream, clock: trace.clock }),
      schema: rehydrated,
    };
  }

  const stream = toStreamFromTrace(algorithm, trace);

  const pick = weighted<Fabricated>(
    [
      [meta.weights?.true ?? 1, true],
      [meta.weights?.false ?? 1, false],
    ],
    stream,
    "T.boolean",
  );

  return {
    [Kind]: "boolean",
    [Meta]: meta,
    trace,
    fabricate: pick,
    schema: rehydrated,
  };
}
