import type { Adaptations } from "../../../Adapter/Types.ts";
import type {
  AnySchema,
  Fabricated as FabricatedBy,
} from "../../../Schema/Types.ts";
import {
  Kind,
  type Adaptation,
  type Meta,
  type Produced,
  type Produces,
} from "../../../Types.ts";

/**
 * A builder that can mint a Schema via `as` — e.g. `T.string`, `T.bigint`.
 * `derive` accepts one alongside a plain Schema so a caller needn't satisfy a
 * `whereby` just to name a derived field's type: the resolver supplies the
 * value, so the field's length/range is irrelevant.
 */
export type Builder<$Schema extends AnySchema = AnySchema> = {
  [Kind]: $Schema[typeof Kind];
  as: (produce: () => any) => $Schema;
};

/**
 * A `derive` source: the Schema whose value and shape a derived field adopts,
 * or a builder that denotes one.
 */
export type Source = AnySchema | Builder;

/**
 * The Schema a source denotes: a plain Schema is itself; a builder is the
 * Schema its `as` mints.
 */
export type Denoted<$Source> = $Source extends AnySchema
  ? $Source
  : $Source extends Builder<infer $Schema>
    ? $Schema
    : never;

/**
 * The value a source resolves to: what the Schema it denotes fabricates to.
 */
export type Resolved<$Source, $Bindings extends unknown[] = []> = FabricatedBy<
  Denoted<$Source>,
  $Bindings
>;

/**
 * Source and resolver are stored raw — the source whether a Schema or a builder
 * (both carry a `[Kind]`, which is all schema derivation needs), and the
 * resolver as plain data from the moment
 * `derive(source).from([...]).as(resolve)` is called: `derive` never builds
 * anything, so unlike a Fabricator's closure there's nothing lossy about
 * storing it. `source` is only used for its shape/type (`Adapter/TypeBox`
 * reflects a derived field as its source's shape, unless the field itself is
 * adapted) — the resolver draws entirely from its input, never from `source`,
 * which may not even have a buildable recipe (a bare `T.string`/`T.bigint`).
 *
 * Unlike every other kind's `Meta`, this one is generic over the fields the
 * resolver reads from the _enclosing object_ as well as the source — that
 * record is what the resolver is handed.
 *
 * `dependencies` is always present, so every derived field has a known set of
 * fields it reads: exactly the keys `.from([...])` names, which is what the
 * resolver's type lets it read. The enclosing object hands the resolver exactly
 * those fields, each at the version current before this field's stage
 * (`object/Stages.ts`), and leaves out an omitted one rather than passing
 * `undefined`. `T.pick`/`T.omit` keep exactly those versions fabricated.
 *
 * `emitted` is the dependencies this field reads as they are emitted: each one
 * `T.partial` had made optional in the `.derive()` stage's base. One is handed
 * to the resolver only when its key is present, whether or not it was
 * fabricated, so a resolver can branch on what the object holds. Every other
 * dependency is handed whenever it was fabricated, which for an
 * `object.partial` version is always, so a derived field from before
 * `T.partial` stays coherent with its inputs. Absent when empty.
 */
export type Meta<$Input, $Source extends Source> = {
  source: $Source;
  resolve: (input: $Input) => Resolved<$Source>;
  dependencies: ReadonlyArray<string>;
  emitted?: ReadonlyArray<string>;
};

export interface Core<
  $Input,
  $Source extends Source,
  $Adaptations extends Adaptations = {},
> {
  [Kind]: "object.derive";
  [Meta]: Meta<$Input, $Source>;
  bindings?: unknown[];
  readonly [Produces]?: Produced<
    Resolved<$Source, NonNullable<this["bindings"]>>
  >;
  readonly [Adaptation]?: $Adaptations;
}
