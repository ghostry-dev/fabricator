import { FabricatorError, initialize, Omitted } from "@ghostry/fabricator";
import { Adaptation } from "@ghostry/fabricator/adapting";
import { Kind, Meta } from "@ghostry/fabricator/internal";
import { describe, expect, test } from "./index.ts";

/**
 * `User` with `name` computed from `first` and `last`. One salt and a derived
 * clock per call, so two `setup`s with the same salt build the same streams:
 * the source and its partial can be fabricated in lockstep.
 */
function setup(salt: string) {
  const instance = initialize({ salt, clock: "derived" });
  const { T } = instance;

  const User = T.object({
    id: T.number.integer.whereby({ min: 1, max: 1_000_000 }),
    first: T.string.whereby({ length: { min: 3, max: 8 } }),
    last: T.string.whereby({ length: { min: 3, max: 8 } }),
    email: T.string.whereby({ length: { min: 5, max: 20 } }),
  }).refine(({ compute }) => ({
    name: compute(T.string)
      .from(["first", "last"])
      .as(({ fabricated }) => `${fabricated.first} ${fabricated.last}`),
  }));

  return { ...instance, User };
}

const KEYS = ["id", "first", "last", "email", "name"] as const;
const SAMPLE = 200;

function sample<$T>(fabricate: () => $T, times = SAMPLE): ReadonlyArray<$T> {
  return Array.from({ length: times }, fabricate);
}

describe("presence", () => {
  test("every key, the computed one included, is seen both present and absent", () => {
    const { T, Fabricator, User } = setup("partial-every-key");

    const built = new Fabricator(T.partial(User));
    const results = sample(() => built.fabricate());

    for (const key of KEYS) {
      expect(results.some((result) => key in result)).toBe(true);
      expect(results.some((result) => !(key in result))).toBe(true);
    }
  });

  test("an absent key is left out, never written as `undefined`", () => {
    const { T, Fabricator, User } = setup("partial-absent");

    const built = new Fabricator(T.partial(User));

    for (const result of sample(() => built.fabricate())) {
      for (const value of Object.values(result)) {
        expect(value).not.toBeUndefined();
      }
    }
  });

  test("present keys are emitted in source order", () => {
    const { T, Fabricator, User } = setup("partial-order");

    const built = new Fabricator(T.partial(User));

    for (const result of sample(() => built.fabricate())) {
      expect(Object.keys(result)).toEqual(KEYS.filter((key) => key in result));
    }
  });

  test("a key list makes only those keys optional", () => {
    const { T, Fabricator, User } = setup("partial-keys");

    const built = new Fabricator(T.partial(User, ["email", "name"]));
    const results = sample(() => built.fabricate());

    for (const result of results) {
      expect(result).toHaveProperty("id");
      expect(result).toHaveProperty("first");
      expect(result).toHaveProperty("last");
    }
    for (const key of ["email", "name"] as const) {
      expect(results.some((result) => !(key in result))).toBe(true);
    }
  });

  test("an unknown key throws", () => {
    const { T, User } = setup("partial-unknown");

    const error = FabricatorError.UnknownFieldError;
    expect(() => T.partial(User, ["nope"] as any)).toThrow(
      expect.objectContaining({
        name: "@ghostry/fabricator:UnknownFieldError",
        field: "nope",
        operation: "make partial",
        available: [...KEYS],
      }),
    );
    expect(() => T.partial(User, ["nope"] as any)).toThrow(error);
  });

  test("a field already of a presence kind is left as it is", () => {
    const { T, User } = setup("partial-presence-kinds");

    const source = User.extend(() => ({
      nick: T.omittable(T.always("n")),
      note: T.optional(T.always("o")),
    }));
    const definition = T.partial(source)[Meta].definition;

    expect(definition.nick[Kind]).toBe("object.omittable");
    expect(definition.note[Kind]).toBe("object.optional");
    expect(definition.id[Kind]).toBe("object.partial");
  });

  test("partial is idempotent", () => {
    const { T, User } = setup("partial-idempotent");

    const once = T.partial(User);
    const twice = T.partial(once);

    expect(twice[Meta].stages).toEqual(once[Meta].stages);
  });
});

describe("coherence with the source", () => {
  test("a present value is what the source fabricates on the first call", () => {
    const a = setup("partial-first-call");
    const b = setup("partial-first-call");

    const full = new a.Fabricator(a.User).fabricate();
    const partial = new b.Fabricator(b.T.partial(b.User)).fabricate();

    for (const key of KEYS) {
      if (key in partial) expect(partial[key]).toBe(full[key]);
    }
  });

  test("read and computed keys match the source on every call, emitted or not", () => {
    const a = setup("partial-lockstep");
    const b = setup("partial-lockstep");

    const source = new a.Fabricator(a.User);
    const partial = new b.Fabricator(b.T.partial(b.User));

    let names = 0;
    for (let i = 0; i < SAMPLE; i++) {
      const full = source.fabricate();
      const result = partial.fabricate();

      for (const key of ["first", "last", "name"] as const) {
        if (key in result) expect(result[key]).toBe(full[key]);
      }
      if ("name" in result) {
        names++;
        expect(result.name).toBe(`${full.first} ${full.last}`);
      }
    }
    expect(names).toBeGreaterThan(0);
  });

  test("a computed field still reads an input that is not emitted", () => {
    const { T, Fabricator, User } = setup("partial-hidden-input");

    const built = new Fabricator(T.partial(User));
    const results = sample(() => built.fabricate()).filter(
      (result) => "name" in result && !("first" in result),
    );

    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      expect(result.name).toMatch(/^\S{3,8} \S{3,8}$/);
    }
  });
});

describe("overrides", () => {
  test("a per-call value forces the key present and reaches the computed field", () => {
    const { T, Fabricator, User } = setup("partial-override-value");

    const built = new Fabricator(T.partial(User));
    const results = sample(() => built.fabricate({ first: "Ann" }));

    for (const result of results) {
      expect(result.first).toBe("Ann");
      if ("name" in result) expect(result.name).toStartWith("Ann ");
    }
    expect(results.some((result) => "name" in result)).toBe(true);
  });

  test("a per-call `Omitted` drops the key while the computed field still reads it", () => {
    const a = setup("partial-override-omitted");
    const b = setup("partial-override-omitted");

    const source = new a.Fabricator(a.User);
    const partial = new b.Fabricator(b.T.partial(b.User));

    for (let i = 0; i < SAMPLE; i++) {
      const full = source.fabricate();
      const result = partial.fabricate({ first: Omitted });

      expect(result).not.toHaveProperty("first");
      if ("name" in result) expect(result.name).toBe(full.name);
    }
  });

  test("a per-call value forces a computed key present", () => {
    const { T, Fabricator, User } = setup("partial-override-computed");

    const built = new Fabricator(T.partial(User));

    for (const result of sample(() => built.fabricate({ name: "Fixed" }))) {
      expect(result.name).toBe("Fixed");
    }
  });

  test("`.override` bakes the same outcomes into the schema", () => {
    const { T, Fabricator, User } = setup("partial-override-baked");

    const present = new Fabricator(T.partial(User).override({ first: "Ann" }));
    for (const result of sample(() => present.fabricate())) {
      expect(result.first).toBe("Ann");
      if ("name" in result) expect(result.name).toStartWith("Ann ");
    }

    const absent = new Fabricator(T.partial(User).override({ first: Omitted }));
    const results = sample(() => absent.fabricate());
    for (const result of results) {
      expect(result).not.toHaveProperty("first");
      if ("name" in result) expect(result.name).toMatch(/^\S{3,8} \S{3,8}$/);
    }
    expect(results.some((result) => "name" in result)).toBe(true);
  });

  test("`.override` rejects a value of the wrong kind", () => {
    const { T, User } = setup("partial-override-invalid");

    expect(() => T.partial(User).override({ id: "seven" } as any)).toThrow(
      FabricatorError.InvalidOverrideValueError,
    );
    expect(() => T.partial(User).override({ name: 7 } as any)).toThrow(
      FabricatorError.InvalidOverrideValueError,
    );
  });

  test("a field the source fixed stays fixed whenever it is present", () => {
    const { T, Fabricator, User } = setup("partial-source-fixed");

    const built = new Fabricator(
      T.partial(User.override({ id: 7, name: "Fixed" })),
    );
    const results = sample(() => built.fabricate());

    for (const result of results) {
      if ("id" in result) expect(result.id).toBe(7);
      if ("name" in result) expect(result.name).toBe("Fixed");
    }
    expect(results.some((result) => !("id" in result))).toBe(true);
  });
});

describe("composition", () => {
  test("a built Fabricator works as the source", () => {
    const { T, Fabricator, User } = setup("partial-built");

    const built = new Fabricator(T.partial(new Fabricator(User)));
    const results = sample(() => built.fabricate());

    expect(results.some((result) => !("name" in result))).toBe(true);
  });

  test("the source's own `.as()` and whole-object adaptation are dropped; a field's own adaptation survives", () => {
    const { T, User } = setup("partial-drop");

    const adapter = { key: "test/dummy" as const, convert: () => "ok" };
    const source = User.extend(() => ({
      tag: T.always("t").adapt(adapter, () => "tagged"),
    }))
      .as(() => ({
        id: 0,
        first: "x",
        last: "y",
        email: "z",
        name: "x y",
        tag: "t" as const,
      }))
      .adapt(adapter, () => "whole");

    const partial = T.partial(source);

    expect(partial[Meta].produce).toBeUndefined();
    expect(partial[Adaptation]).toBeUndefined();
    expect(partial[Meta].definition.tag[Meta].definition[Adaptation]).toEqual({
      "test/dummy": expect.any(Function),
    });
  });

  test("`T.pick` of a partial result keeps a partial computed field's hidden inputs", () => {
    const { T, Fabricator, User } = setup("partial-pick");

    const picked = T.pick(T.partial(User), ["name"]);
    const results = sample(() => new Fabricator(picked).fabricate());

    for (const result of results) {
      expect(Object.keys(result).every((key) => key === "name")).toBe(true);
      if ("name" in result) expect(result.name).toMatch(/^\S{3,8} \S{3,8}$/);
    }
  });

  test("`.extend` on a partial key makes it required again", () => {
    const { T, Fabricator, User } = setup("partial-extend");

    const built = new Fabricator(
      T.partial(User).extend(() => ({ id: T.always(1) })),
    );
    const results = sample(() => built.fabricate());

    for (const result of results) expect(result.id).toBe(1);
    expect(results.some((result) => !("name" in result))).toBe(true);
  });

  test("`.rebase` on an input flows through the partial computed field", () => {
    const { T, Fabricator, User } = setup("partial-rebase");

    const built = new Fabricator(
      T.partial(User).rebase({ first: T.always("Ada") }),
    );
    const results = sample(() => built.fabricate());

    for (const result of results) {
      expect(result.first).toBe("Ada");
      if ("name" in result) expect(result.name).toStartWith("Ada ");
    }
  });

  test("a partial computed field cannot be placed outside `.refine`", () => {
    const { T, User } = setup("partial-detached-compute");

    const partial = T.partial(User);
    const name = partial[Meta].definition.name;

    expect(() => T.object({ name } as any)).toThrow(
      FabricatorError.ComputeOutsideRefineError,
    );
    expect(() =>
      partial.extend(({ base }) => ({ other: base.name }) as any),
    ).toThrow(FabricatorError.ComputeOutsideRefineError);
  });

  test("a partial field outside an object fabricates its value or `Omitted`", () => {
    const { T, Fabricator, User } = setup("partial-standalone");

    const id = T.partial(User)[Meta].definition.id;
    const built = new Fabricator(T.array(id).whereby({ length: 50 }));
    /**
     * Typed as the wrapped value, like `T.omittable`'s outside an object: the
     * sentinel is the object's to read.
     */
    const values: ReadonlyArray<unknown> = built.fabricate();

    expect(values).toContain(Omitted);
    expect(values.some((value) => typeof value === "number")).toBe(true);
  });
});

describe("enumeration", () => {
  function schema(salt: string) {
    const instance = initialize({ salt, clock: "derived" });
    const { T } = instance;

    const source = T.object({ flag: T.boolean, fixed: T.always(1) }).refine(
      ({ compute }) => ({
        label: compute(T.string).as(({ fabricated }) => `${fabricated.flag}`),
      }),
    );

    return { ...instance, schema: T.partial(source) };
  }

  test("coverage reaches both outcomes of every key, the computed one included", () => {
    const { coverage, schema: partial } = schema("partial-coverage");

    const results = [...coverage(partial)];

    for (const key of ["flag", "fixed", "label"] as const) {
      expect(results.some((result) => key in result)).toBe(true);
      expect(results.some((result) => !(key in result))).toBe(true);
    }
    expect(new Set(results.map((result) => result.flag))).toEqual(
      new Set([true, false, undefined]),
    );
  });

  test("combinatorial enumerates presence times each enumerable value", () => {
    const { combinatorial, schema: partial } = schema("partial-combinatorial");

    const enumeration = combinatorial(partial);
    const results = [...enumeration];

    /** `flag`: absent, true, false. `fixed` and `label`: absent, present. */
    expect(enumeration.size).toBe(BigInt(12));
    expect(new Set(results.map((result) => JSON.stringify(result))).size).toBe(
      12,
    );
    for (const result of results) {
      if ("label" in result && "flag" in result) {
        expect(result.label).toBe(`${result.flag}`);
      }
    }
  });
});

describe("recursion", () => {
  test("a partial field over `self` declines at the depth ceiling", () => {
    const { T, Fabricator } = initialize({ salt: "partial-recursive" });

    const Chain = T.recursive((self) =>
      T.partial(
        T.object({
          value: T.number.integer.whereby({ min: 0, max: 9 }),
          next: self,
        }),
        ["next"],
      ),
    ).whereby({ depth: { max: 3 } });

    const built = new Fabricator(Chain);
    const depthOf = (node: { next?: unknown }): number =>
      node.next ? 1 + depthOf(node.next as { next?: unknown }) : 0;

    for (const result of sample(() => built.fabricate(), 50)) {
      expect(depthOf(result)).toBeLessThanOrEqual(3);
    }
  });

  test("a partial field over `self` that a computed field reads cannot decline", () => {
    const { T } = initialize({ salt: "partial-recursive-read" });

    expect(() =>
      T.recursive((self) =>
        T.partial(
          T.object({ next: self }).refine(({ compute }) => ({
            linked: compute(T.boolean)
              .from(["next"])
              .as(({ fabricated }) => fabricated.next !== undefined),
          })),
          ["next"],
        ),
      ).whereby({ depth: { max: 3 } }),
    ).toThrow(FabricatorError.UnterminableRecursiveError);
  });
});

test("a unique leaf under a partial key records a per-call override", () => {
  const { T, Fabricator } = initialize({ salt: "partial-unique" });

  const built = new Fabricator(
    T.partial(T.object({ tag: T.unique.enum.uniform(["a", "b"]) })),
  );

  expect(built.fabricate({ tag: "a" })).toEqual({ tag: "a" });

  for (let i = 0; i < SAMPLE; i++) {
    const result = built.fabricate();
    if ("tag" in result) {
      expect(result.tag).toBe("b");
      break;
    }
  }
});
