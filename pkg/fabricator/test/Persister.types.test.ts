/**
 * Compile-time assertions on what a create function takes and resolves to:
 * overrides for an object schema only, then the hook's own parameters, with the
 * hook's result unwrapped. The value handed to the hook is inferred from the
 * schema even when the hook annotates only the parameters after it.
 *
 * @module
 */

import { Omitted, initialize, type Persister } from "@ghostry/fabricator";
import type { Equals, Expect } from "@ghostry/harness";
import { expect, test } from "./index.ts";

const { T, persister } = initialize({ salt: "persister-types" });

type Tx = { insert: (row: unknown) => Promise<{ key: string }> };

const User = T.object({
  id: T.number,
  name: T.string.whereby({ length: 3 }),
  nick: T.omittable(T.boolean),
});

const plain = persister(User, async (user) => ({ ...user, at: new Date() }));
const required = persister(User, (user, tx: Tx) => tx.insert(user.name));
const optional = persister(User, async (user, tx?: Tx) => [user.id, tx]);
const synchronous = persister(User, (user) => user.nick);
const bulk = persister(
  T.array(User).whereby({ length: 2 }),
  async (users, _: Tx) => users.map((user) => user.name),
);
const primitive = persister(T.number, async (value) => value);

type Result<$Create extends (...args: never) => Promise<unknown>> = Awaited<
  ReturnType<$Create>
>;

export type Assertions = [
  Expect<
    Equals<
      Result<typeof plain>,
      { id: number; name: string; nick?: boolean; at: Date }
    >
  >,
  Expect<Equals<Result<typeof required>, { key: string }>>,
  Expect<Equals<Result<typeof synchronous>, boolean | undefined>>,
  Expect<Equals<Result<typeof bulk>, string[]>>,
  Expect<Equals<Parameters<typeof required>["length"], 2>>,
  Expect<Equals<Parameters<typeof optional>["length"], 0 | 1 | 2>>,
  Expect<Equals<Parameters<typeof plain>["length"], 0 | 1>>,
  Expect<Equals<Parameters<typeof required>[1], Tx>>,
  Expect<Equals<Parameters<typeof bulk>, [_: Tx]>>,
  Expect<Equals<Parameters<typeof primitive>, []>>,
];

/** Never called: each line is an assertion that it does or does not compile. */
export function calls(tx: Tx): void {
  void plain();
  void plain({ name: "ada", nick: Omitted });
  void required({}, tx);
  void required(undefined, tx);
  void optional();
  void optional({ id: 1 }, tx);
  void bulk(tx);

  // @ts-expect-error the hook requires a transaction
  void required({});
  // @ts-expect-error the overrides come first
  void required(tx);
  // @ts-expect-error `name` is a string
  void plain({ name: 1 });
  // @ts-expect-error no such field
  void plain({ nope: 1 });
  // @ts-expect-error an array schema takes no overrides
  void bulk({}, tx);
  // @ts-expect-error nor does a primitive
  void primitive(1);
}

/** A helper can take the instance's `persister` by name. */
export function wire(bound: Persister) {
  return bound(User, async (user) => user.name);
}

test("compiles", () => {
  expect(true).toBe(true);
});
