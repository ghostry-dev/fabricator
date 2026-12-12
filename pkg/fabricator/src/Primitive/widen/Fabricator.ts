import type { AdaptationsOf } from "../../Adapter/Types.ts";
import type {
  Fabricator as BaseFabricator,
  FabricatorContext,
  NaiveFabricator,
} from "../../Fabricator/Types.ts";
import type { Trace } from "../../Random/Types.ts";
import { Children, Kind, Meta, type Adaptation } from "../../Types.ts";
import { Schema, type WidenSchema } from "./Schema.ts";
import type {
  Definition,
  Meta as ThisMeta,
  Resolved,
  Source,
} from "./Types.ts";

export type Fabrication<$Fabricator extends WidenFabricator> =
  $Fabricator extends WidenFabricator<
    infer $Schema extends { [Meta]: ThisMeta }
  >
    ? Resolved<$Schema[typeof Meta]["to"]>
    : never;

export type WidenFabricator<
  $Schema extends { [Meta]: ThisMeta } = { [Meta]: ThisMeta },
> = NaiveFabricator<Resolved<$Schema[typeof Meta]["to"]>> & {
  [Kind]: "widen";
  [Meta]: $Schema[typeof Meta];
  readonly trace: Trace;
  [Children]: BaseFabricator<any>;
  readonly [Adaptation]?: AdaptationsOf<$Schema>;
  schema: WidenSchema<
    $Schema[typeof Meta]["definition"],
    $Schema[typeof Meta]["to"],
    AdaptationsOf<$Schema>
  >;
};

/**
 * `source` is `definition`'s _already-dispatched_ Fabricator, built by
 * `Constructor.ts`'s `make` at this node's own path, so it draws exactly what
 * `definition` would have drawn in this position unwidened.
 *
 * No stream is minted and the value is not checked against `to`: nothing here
 * draws or computes, and `.to(...)`'s `Widens` constraint is what guarantees
 * the value fits. Every other kind trusts its own output the same way; only
 * `compute` and `object.derive` check, because a resolver is caller code typed
 * only by its signature.
 */
export function Fabricator<$Definition extends Definition, $To extends Source>(
  context: FabricatorContext<WidenSchema<$Definition, $To>>,
  source: BaseFabricator<any>,
): WidenFabricator<WidenSchema<$Definition, $To>> {
  const { schema, trace } = context;

  return {
    [Kind]: "widen",
    [Meta]: schema[Meta],
    trace,
    [Children]: source,
    fabricate: () => source.fabricate(),
    schema: Schema(schema),
  };
}
