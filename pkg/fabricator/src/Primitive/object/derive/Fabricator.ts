import type { Adaptations } from "../../../Adapter/Types.ts";
import { FabricatorError } from "../../../Error/index.ts";
import type {
  Fabricator as BaseFabricator,
  FabricatorContext,
} from "../../../Fabricator/Types.ts";
import type { Trace } from "../../../Random/Types.ts";
import { violatesKind } from "../../../Schema/Core.ts";
import { Kind, Meta, type Adaptation } from "../../../Types.ts";
import { type PlainObject } from "../../../Utility/Types.ts";
import type { DeriveSchema } from "./Schema.ts";
import type { Resolved, Source, Meta as ThisMeta } from "./Types.ts";

export type Fabrication<$Fabricator extends DeriveFabricator<any, Source>> =
  $Fabricator extends DeriveFabricator<any, infer $Source>
    ? Resolved<$Source>
    : never;

export type DeriveFabricator<
  $Input,
  $Source extends Source,
  $Adaptations extends Adaptations = {},
> = {
  [Kind]: "object.derive";
  [Meta]: ThisMeta<$Input, $Source>;
  readonly trace: Trace;
  readonly [Adaptation]?: $Adaptations;
  fabricate: (input?: $Input) => Resolved<$Source>;
};

export function isObjectDeriveFabricator(
  candidate: BaseFabricator<unknown>,
): candidate is DeriveFabricator<unknown, Source> {
  return candidate[Kind] === "object.derive";
}

/**
 * Turn an `object.derive` Schema into a live Fabricator. Unlike every other
 * kind, there's nothing of `source` to build here — a derived field's value
 * comes entirely from `resolve`, given the fields it reads. Only an `object`'s
 * stage entries are built this way (`Constructor.ts`'s `buildField`); anywhere
 * else is `DetachedDerivedFieldError` at build time, and so is `.fabricate()`
 * without the fields.
 *
 * `object/Fabricator.ts` hands over exactly `[Meta].dependencies`, each at the
 * version this field reads, so nothing is narrowed here.
 */
export function Fabricator<$Input extends PlainObject, $Source extends Source>(
  context: FabricatorContext<DeriveSchema<$Input, $Source>>,
): DeriveFabricator<$Input, $Source> {
  const { schema, trace } = context;
  return {
    [Kind]: "object.derive",
    [Meta]: schema[Meta],
    trace,
    fabricate: (input) => {
      if (!input) {
        throw new FabricatorError.DetachedDerivedFieldError();
      }

      const meta = schema[Meta];
      const resolved = meta.resolve(input);

      const sourceKind = meta.source[Kind];
      if (violatesKind(sourceKind, resolved)) {
        throw new FabricatorError.DerivedFieldResultMismatchError(
          sourceKind,
          resolved,
        );
      }

      return resolved;
    },
  };
}
