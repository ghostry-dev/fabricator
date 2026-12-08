import type { AdaptationsOf } from "../../Adapter/Types.ts";
import { effectiveDiscreteBigint } from "../../Bound.ts";
import { bigintSampler } from "../../Distribution/index.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import type { Trace } from "../../Random/Types.ts";
import { Claim, Kind, Meta, type Adaptation } from "../../Types.ts";
import { toBigintStrategy } from "../../Unique/Distinct.ts";
import { toLifetimeScope } from "../../Unique/Strategy.ts";
import { Schema, type BigintSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<_ extends BigintFabricator> = Fabricated;

export type BigintFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated> & {
  [Kind]: "bigint";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  /** Present on a `T.unique.bigint` only — see `Types.ts`'s `Claim`. */
  readonly [Claim]?: (value: unknown) => void;
  schema: BigintSchema<$Schema[typeof Meta], AdaptationsOf<$Schema>>;
};

export function Fabricator(
  context: FabricatorContext<BigintSchema>,
): BigintFabricator {
  const { schema, algorithm, trace, exhaustion } = context;
  const meta = schema[Meta];
  const rehydrated = Schema(schema);

  if (meta.produce) {
    const stream = toStreamFromTrace(algorithm, trace);
    const produce = meta.produce;

    return {
      [Kind]: "bigint",
      [Meta]: meta,
      trace,
      fabricate: () => produce({ random: stream, clock: trace.clock }),
      schema: rehydrated,
    };
  }

  const stream = toStreamFromTrace(algorithm, trace);

  if (meta.unique) {
    const scope = toLifetimeScope(
      toBigintStrategy(meta.whereby, stream),
      exhaustion,
    );

    return {
      [Kind]: "bigint",
      [Meta]: meta,
      trace,
      fabricate: () => scope.draw() as bigint,
      [Claim]: scope.claim,
      schema: rehydrated,
    };
  }

  const fabricate = bigintSampler(
    effectiveDiscreteBigint(meta.whereby.min, meta.whereby.max),
    stream,
  );

  return {
    [Kind]: "bigint",
    [Meta]: meta,
    trace,
    fabricate,
    schema: rehydrated,
  };
}
