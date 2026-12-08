import type { AdaptationsOf } from "../../Adapter/Types.ts";
import { weighted } from "../../Distribution/index.ts";
import type {
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { toStreamFromTrace } from "../../Random/index.ts";
import { Children, Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type ChoiceSchema } from "./Schema.ts";
import type { Fabricated, Items, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<$Fabricator extends ChoiceFabricator> =
  $Fabricator extends ChoiceFabricator<
    infer $Schema extends { [Meta]: ThisMeta }
  >
    ? Fabricated<$Schema[typeof Meta]["items"]>
    : never;

export type ChoiceFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Fabricated<$Schema[typeof Meta]["items"]>> & {
  [Kind]: "choice";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  [Children]: ReadonlyArray<NaiveFabricator<any>>;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: ChoiceSchema<$Schema[typeof Meta]["items"], AdaptationsOf<$Schema>>;
};

/**
 * `weightings` are each option's _already-dispatched_ Fabricator, one per
 * `[Meta].items` entry, built by `Constructor.ts`'s `make` before this call —
 * mirrors `array.Fabricator`'s `element`, just one per option instead of one
 * shared across every element. The weighted pick happens on this field's
 * private stream; only the chosen option's `fabricate()` is called, so an
 * unpicked option never advances its stream (safe for the same reason skipping
 * `object.omittable`'s inner draw is — see AGENTS.md's "Randomness").
 */
export function Fabricator<$Items extends Items>(
  context: FabricatorContext<ChoiceSchema<$Items>>,
  weightings: ReadonlyArray<readonly [number, NaiveFabricator<any>]>,
): ChoiceFabricator<ChoiceSchema<$Items>> {
  const { schema, algorithm, trace } = context;
  const meta = schema[Meta];
  const rehydrated = Schema(schema);
  const options = weightings.map(([, option]) => option);

  if (meta.produce) {
    const stream = toStreamFromTrace(algorithm, trace);
    const produce = meta.produce;

    return {
      [Kind]: "choice",
      [Meta]: meta,
      trace,
      [Children]: options,
      fabricate: () => produce({ random: stream, clock: trace.clock }),
      schema: rehydrated,
    };
  }

  const stream = toStreamFromTrace(algorithm, trace);
  const pick = weighted(weightings, stream, "T.choice");
  const fabricate = () => pick().fabricate();

  return {
    [Kind]: "choice",
    [Meta]: meta,
    trace,
    [Children]: options,
    fabricate,
    schema: rehydrated,
  };
}
