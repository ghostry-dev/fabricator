import { expect, test } from "./index.ts";
import { FabricatorError, initialize } from "@ghostry/fabricator";
import { Meta } from "@ghostry/fabricator/internal";

test("a derived field's resolver returning a value matching its source's kind fabricates normally", () => {
  const { T, Fabricator } = initialize({ salt: "derive-valid" });

  const schema = T.object({ createdAt: T.date }).derive(({ derive }) => ({
    day: derive(T.date)
      .from(["createdAt"])
      .as(({ createdAt }) => createdAt),
  }));

  const result = new Fabricator(schema).fabricate();

  expect(result.day).toEqual(result.createdAt);
});

test("a derived field's resolver returning a value that violates its source's declared kind throws at fabricate() time", () => {
  const { T, Fabricator } = initialize({ salt: "derive-invalid" });

  const schema = T.object({ createdAt: T.date }).derive(({ derive }) => ({
    // A bug: declares a `date` source but the resolver actually returns a
    // string — TS's `Resolved<$Source>` would normally catch this at the
    // call site, but the cast bypasses it, so this must be caught at
    // runtime instead.
    day: derive(T.date)
      .from([])
      .as(() => "not-a-date" as unknown as Date),
  }));

  expect(() => new Fabricator(schema).fabricate()).toThrow();
});

test("a `.from` resolver is handed only the fields it names", () => {
  const { T, Fabricator } = initialize({ salt: "derive-from" });

  let seen: string[] = [];
  const schema = T.object({
    first: T.always("Ada"),
    last: T.always("Lovelace"),
    email: T.always("ada@example.com"),
  }).derive(({ derive }) => ({
    name: derive(T.string)
      .from(["first", "last"])
      .as((input) => {
        seen = Object.keys(input);
        return `${input.first} ${input.last}`;
      }),
  }));

  const result = new Fabricator(schema).fabricate();

  expect(result.name).toBe("Ada Lovelace");
  expect(seen).toEqual(["first", "last"]);
});

test("an omitted `.from` dependency is absent, not `undefined`", () => {
  const { T, Fabricator } = initialize({ salt: "derive-from-omitted" });

  const schema = T.object({
    nickname: T.omittable(T.always("Ace")).weighted({ value: 0 }),
  }).derive(({ derive }) => ({
    hasNickname: derive(T.boolean)
      .from(["nickname"])
      .as((input) => "nickname" in input),
  }));

  expect(new Fabricator(schema).fabricate().hasNickname).toBe(false);
});

test("a `.from` key outside the `.derive()` stage's base throws", () => {
  const { T } = initialize({ salt: "derive-from-unknown" });

  const base = T.object({ a: T.always(1) });

  expect(() =>
    base.derive(({ derive }) => ({
      b: derive(T.number)
        .from(["nope"] as any)
        .as(() => 2),
    })),
  ).toThrow(
    expect.objectContaining({
      name: "@ghostry/fabricator:UnknownFieldError",
      field: "nope",
      available: ["a"],
      operation: "derive from",
    }),
  );
});

test("derived fields resolve in stage order, each after the ones it reads", () => {
  const { T, Fabricator } = initialize({ salt: "derive-order" });

  const staged = T.object({ a: T.always(1) })
    .derive(({ derive }) => ({
      b: derive(T.number)
        .from(["a"])
        .as(({ a }) => a + 1),
    }))
    .derive(({ derive }) => ({
      c: derive(T.number)
        .from(["b"])
        .as(({ b }) => b + 1),
    }));

  expect(new Fabricator(staged).fabricate()).toEqual({ a: 1, b: 2, c: 3 });
});

test("a later `.derive()` replacing a field an earlier derived field reads leaves that reader on the original", () => {
  const { T, Fabricator } = initialize({ salt: "derive-stages" });

  const schema = T.object({ y: T.always(1) })
    .derive(({ derive }) => ({
      x: derive(T.number)
        .from(["y"])
        .as(({ y }) => y + 1),
    }))
    /** Reads `x`, which read the original `y`: no cycle. */
    .derive(({ derive }) => ({
      y: derive(T.number)
        .from(["x"])
        .as(({ x }) => x * 10),
    }));

  expect(new Fabricator(schema).fabricate()).toEqual({ y: 20, x: 2 });
});

test("a fixed derived field reads nothing", () => {
  const { T, Fabricator } = initialize({ salt: "derive-fixed" });

  const schema = T.object({ y: T.always(1) })
    .derive(({ derive }) => ({
      x: derive(T.number)
        .from(["y"])
        .as(({ y }) => y),
    }))
    .override({ x: 5 })
    .derive(({ derive }) => ({
      y: derive(T.number)
        .from(["x"])
        .as(({ x }) => x * 2),
    }));

  expect(new Fabricator(schema).fabricate()).toEqual({ y: 10, x: 5 });
});

test("a derived field cannot be placed by `T.object` or `.extend`", () => {
  const { T } = initialize({ salt: "derive-outside-derive" });

  const staged = T.object({ a: T.always(1) }).derive(({ derive }) => ({
    b: derive(T.number)
      .from(["a"])
      .as(({ a }) => a + 1),
  }));
  const b = staged[Meta].definition.b;

  expect(() => T.object({ b } as any)).toThrow(
    expect.objectContaining({
      name: "@ghostry/fabricator:DerivedFieldOutsideDeriveError",
      field: "b",
      operation: "object",
    }),
  );
  expect(() => staged.extend(({ base }) => ({ alias: base.b }) as any)).toThrow(
    expect.objectContaining({
      name: "@ghostry/fabricator:DerivedFieldOutsideDeriveError",
      field: "alias",
      operation: "extend",
    }),
  );
});

test("a derived field anywhere but an object's own field throws when built", () => {
  const { T, Fabricator } = initialize({ salt: "derive-detached" });

  const staged = T.object({ a: T.always(1) }).derive(({ derive }) => ({
    b: derive(T.number)
      .from(["a"])
      .as(({ a }) => a + 1),
  }));
  const b = staged[Meta].definition.b;

  expect(
    () => new Fabricator(T.array(b as any).whereby({ length: 1 })),
  ).toThrow(FabricatorError.DetachedDerivedFieldError);
});

test("`.extend` replacing a field a derived field reads changes what it reads", () => {
  const { T, Fabricator } = initialize({ salt: "derive-extend" });

  /** `T.enum`, so `"grace"` fits the type `greeting` reads `name` as. */
  const schema = T.object({ name: T.enum.uniform(["ada", "grace"]) })
    .derive(({ derive }) => ({
      greeting: derive(T.string)
        .from(["name"])
        .as(({ name }) => `hi ${name}`),
    }))
    .extend(() => ({ name: T.always("grace") }));

  expect(new Fabricator(schema).fabricate()).toEqual({
    name: "grace",
    greeting: "hi grace",
  });
});

test("`.extend` after a `.derive()` replaced a field changes only its current version", () => {
  const { T, Fabricator } = initialize({ salt: "derive-extend-stages" });

  const schema = T.object({ name: T.always("ada") })
    .derive(({ derive }) => ({
      greeting: derive(T.string)
        .from(["name"])
        .as(({ name }) => `hi ${name}`),
    }))
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as(({ name }) => name.toUpperCase()),
    }))
    .derive(({ derive }) => ({
      shout: derive(T.string)
        .from(["name"])
        .as(({ name }) => `${name}!`),
    }))
    .extend(() => ({ name: T.always("GRACE") }));

  expect(new Fabricator(schema).fabricate()).toEqual({
    name: "GRACE",
    greeting: "hi ada",
    shout: "GRACE!",
  });
});
test("a derived field replacing its own key reads that field's original draw", () => {
  /** `"derived"`, so the two instances share a clock as well as a salt. */
  const plain = initialize({ salt: "derive-replace", clock: "derived" });
  const deriving = initialize({ salt: "derive-replace", clock: "derived" });

  const shape = (T: typeof plain.T) =>
    T.object({
      name: T.enum.uniform(["ada", "grace", "edsger"]),
      age: T.number.integer.whereby({ min: 0, max: 99 }),
    });

  const schema = shape(deriving.T).derive(({ derive }) => ({
    name: derive(deriving.T.string)
      .from(["name"])
      .as(({ name }) => name.toUpperCase()),
  }));

  const before = new plain.Fabricator(shape(plain.T));
  const after = new deriving.Fabricator(schema);

  for (let i = 0; i < 20; i++) {
    const original = before.fabricate();
    expect(after.fabricate()).toEqual({
      name: original.name.toUpperCase(),
      age: original.age,
    });
  }
});

test("a `.from` naming its own replaced key is handed only the original", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-from" });

  let seen: unknown;
  const schema = T.object({ name: T.always("ada"), age: T.always(36) }).derive(
    ({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as((input) => {
          seen = input;
          return input.name.toUpperCase();
        }),
    }),
  );

  expect(new Fabricator(schema).fabricate()).toEqual({ name: "ADA", age: 36 });
  expect(seen).toEqual({ name: "ada" });
});

test("a key replaced twice hands the second resolver the first one's value", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-twice" });

  const schema = T.object({ name: T.always("ada") })
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as(({ name }) => name.toUpperCase()),
    }))
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as(({ name }) => `${name}!`),
    }));

  expect(new Fabricator(schema).fabricate()).toEqual({ name: "ADA!" });
});

test("replacing an overridden field reads the overridden value", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-fixed" });

  const schema = T.object({ name: T.enum.uniform(["ada", "grace"]) })
    .override({ name: "grace" })
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as(({ name }) => name.toUpperCase()),
    }));

  expect(new Fabricator(schema).fabricate()).toEqual({ name: "GRACE" });
});

test("replacing an omitted field leaves its key absent from the resolver's input", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-omitted" });

  const schema = T.object({
    nickname: T.omittable(T.always("Ace")).weighted({ value: 0 }),
  }).derive(({ derive }) => ({
    nickname: derive(T.string)
      .from(["nickname"])
      .as((input) => ("nickname" in input ? "present" : "absent")),
  }));

  expect(new Fabricator(schema).fabricate()).toEqual({ nickname: "absent" });
});

test("a `.derive()` replacing a key leaves earlier readers on the original and later ones on the new value", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-readers" });

  const schema = T.object({ name: T.always("ada") })
    .derive(({ derive }) => ({
      greeting: derive(T.string)
        .from(["name"])
        .as(({ name }) => `hi ${name}`),
    }))
    /**
     * Reads `greeting` too: `greeting` read the original `name`, so that is no
     * cycle.
     */
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name", "greeting"])
        .as(({ name, greeting }) => `${name.toUpperCase()} (${greeting})`),
    }))
    .derive(({ derive }) => ({
      shout: derive(T.string)
        .from(["name"])
        .as(({ name }) => `${name}!`),
    }));

  expect(new Fabricator(schema).fabricate()).toEqual({
    name: "ADA (hi ada)",
    greeting: "hi ada",
    shout: "ADA (hi ada)!",
  });
});
test("`T.pick`/`T.omit` keep a replaced field's original fabricated", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-subset" });

  const schema = T.object({ name: T.always("ada"), age: T.always(36) })
    .derive(({ derive }) => ({
      name: derive(T.string)
        .from(["name"])
        .as(({ name }) => name.toUpperCase()),
    }))
    .derive(({ derive }) => ({
      greeting: derive(T.string)
        .from(["name"])
        .as(({ name }) => `hi ${name}`),
    }));

  expect(new Fabricator(T.omit(schema, ["age"])).fabricate()).toEqual({
    name: "ADA",
    greeting: "hi ADA",
  });
  expect(new Fabricator(T.pick(schema, ["greeting"])).fabricate()).toEqual({
    greeting: "hi ADA",
  });
});

test("a per-call override of a replaced key skips its resolver", () => {
  const { T, Fabricator } = initialize({ salt: "derive-replace-override" });

  let calls = 0;
  const schema = T.object({ name: T.always("ada") }).derive(({ derive }) => ({
    name: derive(T.string)
      .from(["name"])
      .as(({ name }) => {
        calls++;
        return name.toUpperCase();
      }),
  }));

  expect(new Fabricator(schema).fabricate({ name: "bob" })).toEqual({
    name: "bob",
  });
  expect(calls).toBe(0);
});
