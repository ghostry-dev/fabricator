import { FabricatorError } from "../Error/index.ts";
import { isObjectSchema } from "../Primitive/object/Schema.ts";
import type {
  Core as ObjectCore,
  Override,
} from "../Primitive/object/Types.ts";
import { isSchema } from "../Schema/Core.ts";
import type { AnySchema, Fabricated } from "../Schema/Types.ts";
import type { Meta } from "../Types.ts";
import type { FabricatorFor } from "./Fabricate.ts";

/**
 * What a create function takes: an object schema's overrides, then whatever the
 * hook declared after the value. Only `object` Fabricators take overrides, so
 * any other schema's create function takes the hook's parameters alone.
 *
 * The overrides are optional only while everything after them is: a required
 * parameter cannot follow an optional one, so a hook with a required parameter
 * makes them an explicit `{}` or `undefined`.
 */
type CreateParameters<
  $Schema,
  $Arguments extends unknown[],
> = $Schema extends ObjectCore
  ? [] extends $Arguments
    ? [
        overrides?: Override<$Schema[typeof Meta]["definition"]>,
        ...args: $Arguments,
      ]
    : [
        overrides: Override<$Schema[typeof Meta]["definition"]> | undefined,
        ...args: $Arguments,
      ]
  : $Arguments;

/**
 * Pair a schema with the function that saves its values, as a create function:
 * each call fabricates one value, hands it to `persist`, and resolves to
 * whatever `persist` does. Saving is entirely the caller's — this library knows
 * no database, and `persist` is any function, returning a promise or not.
 *
 * Object overrides are per-call rather than left to `.override(...)` on the
 * schema, as `fabricate` leaves them: an override written inline there is a new
 * schema, so a new build, whose sequences and `T.unique` leaves start again. A
 * repeated value is usually harmless in memory and a key collision in a table.
 *
 * The create function's type is written out here rather than named. An editor
 * prints a named alias with its type arguments, which is the whole schema; a
 * written-out signature prints the parameters and the result (see AGENTS.md's
 * "What an editor prints").
 */
export type Persister = <
  const $Schema extends AnySchema & { readonly fabricate?: never },
  $Arguments extends unknown[],
  $Result,
>(
  schema: $Schema,
  persist: (value: Fabricated<$Schema>, ...args: $Arguments) => $Result,
) => (
  ...parameters: CreateParameters<$Schema, $Arguments>
) => Promise<Awaited<$Result>>;

/**
 * Bind `persister` to one instance's {@link FabricatorFor}, the lookup
 * `fabricate` uses, so a created value and a fabricated one never repeat each
 * other's place in a stream. The lookup runs per call, so a create function
 * held at module level follows the scope each call is made in.
 *
 * The schema is checked here, where a mistake in it is written, rather than at
 * the first create. Nothing is built until then, so pairing a schema with a
 * hook takes no construction ordinal.
 */
export function Persister(fabricatorFor: FabricatorFor): Persister {
  return <
    const $Schema extends AnySchema & { readonly fabricate?: never },
    $Arguments extends unknown[],
    $Result,
  >(
    schema: $Schema,
    persist: (value: Fabricated<$Schema>, ...args: $Arguments) => $Result,
  ) => {
    if (!isSchema(schema))
      throw new FabricatorError.FabricateArgumentError("persister", schema);

    /**
     * Decided by kind, not by looking at the first argument: `compute` and
     * `object.derive` Fabricators take a `fabricate` parameter of their own,
     * which a hook's argument must never reach.
     */
    const overridable = isObjectSchema(schema);

    /**
     * `async`, so a rejected override rejects the promise as a failed save
     * does. The draw still happens before the call returns, ahead of any
     * `await`: concurrent creates draw in call order however their saves
     * interleave, and the ambient `wrap` frame is open on a carrier that cannot
     * hold one across an `await`.
     */
    return async (
      ...parameters: CreateParameters<$Schema, $Arguments>
    ): Promise<Awaited<$Result>> => {
      const fabricator: { fabricate: (overrides?: any) => unknown } =
        fabricatorFor(schema);
      const [value, args] = overridable
        ? [fabricator.fabricate(parameters[0]), parameters.slice(1)]
        : [fabricator.fabricate(), parameters];

      return await persist(
        value as Fabricated<$Schema>,
        ...(args as $Arguments),
      );
    };
  };
}
