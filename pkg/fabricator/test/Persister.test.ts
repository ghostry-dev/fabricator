import {
  FabricatorError,
  Omitted,
  initialize,
  layer,
} from "@ghostry/fabricator";
import { attest, expect, test } from "./index.ts";

const CLOCK = new Date("2024-01-01T00:00:00Z");

/** The promise's rejection, or a failure if it resolved. */
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

test("the hook gets what fabricate would draw, and the create call resolves to its result", async () => {
  const viaPersister = initialize({ salt: "persister-same", clock: CLOCK });
  const viaFabricate = initialize({ salt: "persister-same", clock: CLOCK });

  const schemaOf = ({ T }: typeof viaPersister) =>
    T.object({ id: T.number, name: T.string.whereby({ length: 5 }) });

  const saved: unknown[] = [];
  const create = viaPersister.persister(
    schemaOf(viaPersister),
    async (value) => {
      saved.push(value);
      return { ...value, createdAt: "now" };
    },
  );
  const rows = [await create(), await create()];

  const S = schemaOf(viaFabricate);
  const expected = [viaFabricate.fabricate(S), viaFabricate.fabricate(S)];

  expect(saved).toEqual(expected);
  expect(rows).toEqual(
    expected.map((value) => ({ ...value, createdAt: "now" })),
  );
});

test("a synchronous hook's result is resolved too, and a hook returning nothing resolves to undefined", async () => {
  const { T, persister } = initialize({ salt: "persister-sync" });

  expect(await persister(T.always(3), (value) => value * 2)()).toBe(6);
  expect(await persister(T.always(3), () => {})()).toBe(undefined);
});

/**
 * Why overrides are per-call here: an inline `.override(...)` is a new schema
 * and a new build, so its sequence starts at 1 every time — a key collision
 * once the rows land in one table.
 */
test("a sequence counts across creates with different overrides, where an inline .override restarts it", async () => {
  const { T, fabricate, persister } = initialize({ salt: "persister-seq" });
  const User = T.object({
    id: T.number.integer.sequence,
    role: T.enum.uniform(["admin", "member"]),
  });
  const create = persister(User, async (user) => user);

  expect([
    await create({ role: "admin" }),
    await create({ role: "member" }),
    await create({ role: "admin" }),
  ]).toEqual([
    { id: 1, role: "admin" },
    { id: 2, role: "member" },
    { id: 3, role: "admin" },
  ]);

  const inline = [1, 2].map(() => fabricate(User.override({ role: "admin" })));
  expect(inline.map((user) => user.id)).toEqual([1, 1]);
});

test("overrides reach nested objects and can omit a field", async () => {
  const { T, persister } = initialize({ salt: "persister-overrides" });
  const create = persister(
    T.object({
      nick: T.omittable(T.string.whereby({ length: 4 })),
      address: T.object({ city: T.always("Paris"), zip: T.number }),
    }),
    async (value) => value,
  );

  const row = await create({ nick: Omitted, address: { zip: 1 } });

  expect(row).toEqual({ address: { city: "Paris", zip: 1 } });
  expect("nick" in row).toBe(false);
});

test("create functions and fabricate continue one Fabricator of a schema", async () => {
  const { T, fabricate, persister } = initialize({ salt: "persister-shared" });
  const S = T.object({ id: T.number.integer.sequence });
  const first = persister(S, async ({ id }) => id);
  const second = persister(S, async ({ id }) => id);

  expect([await first(), fabricate(S).id, await second()]).toEqual([1, 2, 3]);
});

test("pairing a schema with a hook builds nothing; the first create takes the one ordinal", async () => {
  const { T, Fabricator, persister } = initialize({
    salt: "persister-ordinal",
  });

  const create = persister(T.boolean, async (value) => value);
  expect(new Fabricator(T.number).trace.ordinal).toBe(0);

  for (let i = 0; i < 5; i++) await create();
  expect(new Fabricator(T.number).trace.ordinal).toBe(2);
});

test("the hook's own parameters follow an object schema's overrides", async () => {
  const { T, persister } = initialize({ salt: "persister-args" });
  const calls: unknown[] = [];
  const create = persister(
    T.object({ id: T.number.integer.sequence }),
    async ({ id }, tx: { name: string }, note?: string) => {
      calls.push([id, tx.name, note]);
    },
  );

  await create({}, { name: "one" });
  await create(undefined, { name: "two" }, "noted");
  await create({ id: 9 }, { name: "three" });

  expect(calls).toEqual([
    [1, "one", undefined],
    [2, "two", "noted"],
    [9, "three", undefined],
  ]);
});

/**
 * `compute`'s Fabricator takes a `fabricate` parameter of its own (`{ from }`),
 * so a hook's first argument handed to it would replace its inputs.
 */
test("any other schema's create function takes the hook's parameters alone", async () => {
  const { T, persister } = initialize({ salt: "persister-non-object" });

  const createMany = persister(
    T.array(T.object({ id: T.number.integer.sequence })).whereby({ length: 3 }),
    async (rows, table: string) => rows.map(({ id }) => `${table}:${id}`),
  );
  expect(await createMany("users")).toEqual(["users:1", "users:2", "users:3"]);
  expect(await createMany("posts")).toEqual(["posts:4", "posts:5", "posts:6"]);

  const createSum = persister(
    T.compute(T.number)
      .from([T.always(1), T.always(2)])
      .as(([a, b]) => a + b),
    async (sum, options: { from: [number, number] }) => [sum, options.from],
  );
  expect(await createSum({ from: [10, 20] })).toEqual([3, [10, 20]]);
});

/**
 * The draw happens before the create call returns, so what each call saves
 * depends on call order, never on how the saves interleave.
 */
test("concurrent creates draw in call order, whatever order their saves finish in", async () => {
  const draw = async (delays: ReadonlyArray<number>) => {
    const { T, persister } = initialize({
      salt: "persister-concurrent",
      clock: CLOCK,
    });
    const create = persister(
      T.object({ id: T.number.integer.sequence, n: T.number }),
      async (value, delay: number) => {
        await new Promise((resolve) => setTimeout(resolve, delay));
        return value;
      },
    );
    return Promise.all(delays.map((delay) => create({}, delay)));
  };

  const rows = await draw([10, 5, 0]);

  expect(rows.map(({ id }) => id)).toEqual([1, 2, 3]);
  expect(await draw([0, 5, 10])).toEqual(rows);
});

test("a create function follows the wrap each call is made in, and agrees with the scope's own", async () => {
  const instance = initialize({ salt: "persister-wrap", clock: CLOCK });
  const S = instance.T.object({ id: instance.T.number.integer.sequence });
  const create = instance.persister(S, async ({ id }) => id);

  expect(await create()).toBe(1);

  for (const salt of [layer("a"), layer("b")]) {
    const ids = await instance.wrap({ salt }, async (scope) => [
      await create(),
      await scope.persister(S, async ({ id }) => id)(),
      await create(),
    ]);
    expect(ids).toEqual([1, 2, 3]);
  }

  expect(await create()).toBe(2);
});

test("a hook's failure reaches the caller as it was thrown, and the next create carries on", async () => {
  const { T, persister } = initialize({ salt: "persister-failure" });
  const S = T.object({ id: T.number.integer.sequence });
  const failure = new Error("unique violation");

  const rejecting = persister(S, async () => {
    throw failure;
  });
  const throwing = persister(S, () => {
    throw failure;
  });

  expect(await rejection(rejecting())).toBe(failure);
  expect(await rejection(throwing())).toBe(failure);
  expect(await persister(S, async ({ id }) => id)()).toBe(3);
});

test("a rejected override rejects the promise, and the hook never runs", async () => {
  const { T, persister } = initialize({ salt: "persister-bad-override" });
  let ran = false;
  const create = persister(T.object({ id: T.number }), async () => {
    ran = true;
  });

  expect(
    // @ts-expect-error no such field
    await rejection(create({ nope: 1 })),
  ).toBeInstanceOf(FabricatorError.UnknownFieldError);
  expect(
    // @ts-expect-error not a number
    await rejection(create({ id: "1" })),
  ).toBeInstanceOf(FabricatorError.InvalidOverrideValueError);
  expect(ran).toBe(false);
});

test("anything but a Schema is rejected at once, at the type and at runtime", () => {
  const { T, Fabricator, persister } = initialize({ salt: "persister-schema" });
  const hook = async () => {};

  const error = attest.throws(FabricatorError.FabricateArgumentError, () =>
    // @ts-expect-error a built Fabricator is not a Schema
    persister(new Fabricator(T.number), hook),
  );
  expect(error.operation).toBe("persister");
  expect(error.message).toStartWith("persister(...) takes a Schema");

  // @ts-expect-error a bare builder still needs `.whereby(...)`
  expect(() => persister(T.array(T.number), hook)).toThrow(
    FabricatorError.FabricateArgumentError,
  );
  // @ts-expect-error carries `[Kind]`, but no `[Meta]` until `.whereby(...)`
  expect(() => persister(T.string, hook)).toThrow(
    FabricatorError.FabricateArgumentError,
  );
  // @ts-expect-error not a schema at all
  expect(() => persister({ name: "x" }, hook)).toThrow(
    FabricatorError.FabricateArgumentError,
  );
});
