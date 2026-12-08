import type { AdaptationsOf } from "../../Adapter/Types.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import { Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type OpaqueSchema } from "./Schema.ts";
import type { Fabricated, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<$Fabricator extends OpaqueFabricator> =
  $Fabricator extends OpaqueFabricator<infer $Schema>
    ? $Schema[typeof Meta] extends ThisMeta<infer $T>
      ? Fabricated<$T>
      : never
    : never;

export type OpaqueFabricator<
  $Schema extends { [Meta]: ThisMeta<any> } = { [Meta]: ThisMeta },
> = NaiveFabricator<
  $Schema[typeof Meta] extends ThisMeta<infer $T> ? Fabricated<$T> : never
> & {
  [Kind]: "opaque";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: $Schema[typeof Meta] extends ThisMeta<infer $T>
    ? OpaqueSchema<$T, AdaptationsOf<$Schema>>
    : never;
};

export function Fabricator<$T>(
  context: FabricatorContext<OpaqueSchema<$T>>,
): OpaqueFabricator<OpaqueSchema<$T>> {
  const { schema, algorithm, trace } = context;
  const meta = schema[Meta];

  /**
   * The one kind that does _not_ short-circuit on `produce` before obtaining a
   * stream — for every other kind `produce` means "no randomness needed,"
   * whereas here the stream is precisely what `produce` is called with. So this
   * always draws its stream and always records `trace`, the inverse of `always`
   * (a fixed value, which never draws). Don't collapse the `toStreamFromTrace`
   * call: the branch structure is what every other kind's own conditional
   * stream minting mirrors.
   */
  const stream = toStreamFromTrace(algorithm, trace);

  return {
    [Kind]: "opaque",
    [Meta]: meta,
    trace,
    fabricate: () => meta.produce({ random: stream, clock: trace.clock }),
    schema: Schema(schema),
  };
}
