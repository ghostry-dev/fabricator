import type { AdaptationsOf } from "../../Adapter/Types.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import { Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type SymbolSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<_ extends SymbolFabricator> = Fabricated;

export type SymbolFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated> & {
  [Kind]: "symbol";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: SymbolSchema<$Schema[typeof Meta], AdaptationsOf<$Schema>>;
};

/**
 * A bare symbol draws no randomness at all — `Symbol(meta.key)` is
 * deterministic — so only the `.as(...)`-overridden path ever obtains a stream.
 * The bare path still records `trace`, like every other node.
 */
export function Fabricator(
  context: FabricatorContext<SymbolSchema>,
): SymbolFabricator {
  const { schema, algorithm, trace } = context;
  const meta = schema[Meta];
  const rehydrated = Schema({ ...schema, [Meta]: meta });

  if (meta.produce) {
    const stream = toStreamFromTrace(algorithm, trace);
    const produce = meta.produce;

    return {
      [Kind]: "symbol",
      [Meta]: meta,
      trace,
      fabricate: () => produce({ random: stream, clock: trace.clock }),
      schema: rehydrated,
    };
  }

  return {
    [Kind]: "symbol",
    [Meta]: meta,
    trace,
    fabricate: () => Symbol(meta.key),
    schema: rehydrated,
  };
}
