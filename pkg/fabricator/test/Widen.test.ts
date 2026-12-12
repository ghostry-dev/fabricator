import { attest, expect, test } from "./index.ts";
import { FabricatorError, initialize, Omitted } from "@ghostry/fabricator";
import { Children, Kind } from "@ghostry/fabricator/internal";

test("a widen fabricates its source's value", () => {
  const { T, Fabricator } = initialize({ salt: "widen-value" });

  const built = new Fabricator(
    T.widen(T.enum.uniform(["a", "b"])).to(T.string),
  );

  for (let i = 0; i < 20; i++) {
    expect(["a", "b"]).toContain(built.fabricate());
  }
});

/**
 * The source is built at the widen's own path, so wrapping a field in a widen
 * leaves its data, and every sibling's, exactly as it was.
 */
test("widening a field fabricates the same data as the unwidened field", () => {
  const fabricate = (widen: boolean) => {
    const { T, Fabricator } = initialize({
      salt: "widen-parity",
      clock: "derived",
    });
    const count = T.number.integer.whereby({ min: 0, max: 1000 });
    const tags = T.array(T.enum.uniform(["x", "y", "z"])).whereby({
      length: { max: 5 },
    });
    const built = new Fabricator(
      T.object({
        count: widen ? T.widen(count).to(T.number) : count,
        tags: widen
          ? T.widen(tags).to(
              T.array(T.string.as(() => "")).whereby({ length: { max: 9 } }),
            )
          : tags,
        label: T.string.whereby({ length: 6 }),
      }),
    );
    return [built.fabricate(), built.fabricate(), built.fabricate()];
  };

  expect(fabricate(true)).toEqual(fabricate(false));
});

test("a widen nested in an array fabricates per element", () => {
  const { T, Fabricator } = initialize({ salt: "widen-in-array" });

  const results = new Fabricator(
    T.array(
      T.widen(T.number.integer.whereby({ min: 0, max: 9 })).to(T.number),
    ).whereby({ length: { min: 20, max: 30 } }),
  ).fabricate();

  expect(results.every((n) => Number.isInteger(n) && n >= 0 && n <= 9)).toBe(
    true,
  );
  expect(new Set(results).size).toBeGreaterThan(1);
});

test("an override takes any value of the declared type and rejects another kind", () => {
  const { T, Fabricator } = initialize({ salt: "widen-override" });

  const tag = T.widen(T.enum.uniform(["a", "b"])).to(T.string);
  const schema = T.object({ tag, maybe: T.nullable(tag) });

  expect(new Fabricator(schema.override({ tag: "zzz" })).fabricate().tag).toBe(
    "zzz",
  );
  expect(new Fabricator(schema).fabricate({ tag: "zzz" }).tag).toBe("zzz");
  expect(() => schema.override({ tag: 1 as unknown as string })).toThrow(
    FabricatorError.InvalidOverrideValueError,
  );
  expect(() => schema.override({ maybe: 1 as unknown as string })).toThrow(
    FabricatorError.InvalidOverrideValueError,
  );
  expect(schema.override({ maybe: "zzz" })).toBeDefined();
});

/**
 * Enumeration plans the source's own axis, unpermuted a second time, so a
 * widened field is scheduled exactly as the unwidened one.
 */
test("coverage and combinatorial enumerate a widened source as they would unwidened", () => {
  const enumerate = (widen: boolean) => {
    const { T, combinatorial, coverage } = initialize({
      salt: "widen-enumeration",
      clock: "derived",
    });
    const letter = T.enum.uniform(["a", "b", "c"]);
    const flag = T.boolean;
    const schema = T.object({
      letter: widen ? T.widen(letter).to(T.string) : letter,
      flag: widen ? T.widen(flag).to(T.boolean) : flag,
      n: T.number,
    });
    return {
      combinatorial: [...combinatorial(schema)],
      coverage: [...coverage(schema)],
    };
  };

  const widened = enumerate(true);

  expect(widened.combinatorial).toHaveLength(6);
  expect(new Set(widened.coverage.map((r) => r.letter))).toEqual(
    new Set(["a", "b", "c"]),
  );
  expect(widened).toEqual(enumerate(false));
});

test("capacity counts a widened unique leaf", () => {
  const { T, capacity } = initialize({ salt: "widen-capacity" });

  expect(
    capacity(T.widen(T.unique.enum.uniform(["a", "b", "c"])).to(T.string)),
  ).toBe(BigInt(3));
});

test("a per-call override on a widened unique leaf is claimed", () => {
  const { T, Fabricator } = initialize({
    salt: "widen-claim",
    clock: new Date(0),
  });
  const built = new Fabricator(
    T.object({ tag: T.widen(T.unique.enum.uniform(["a", "b"])).to(T.string) }),
  );

  expect(built.fabricate({ tag: "a" })).toEqual({ tag: "a" });
  expect(built.fabricate()).toEqual({ tag: "b" });
  expect(() => built.fabricate()).toThrow(FabricatorError.UniqueExhaustedError);
});

test("a widened self is required and cannot derive a terminal", () => {
  const { T } = initialize({ salt: "widen-recursive-self" });

  const error = attest.throws(FabricatorError.UnterminableRecursiveError, () =>
    T.recursive((self) =>
      T.object({ next: T.widen(self).to(T.opaque(() => null as unknown)) }),
    ).whereby({ depth: { max: 1 } }),
  );

  expect(error.path).toEqual(["next"]);
});

test("a widened collection of self terminates", () => {
  const { T, Fabricator } = initialize({ salt: "widen-recursive-array" });

  const Tree = T.recursive((self) =>
    T.object({
      children: T.widen(T.array(self).whereby({ length: { max: 2 } })).to(
        T.array(self).whereby({ length: { max: 5 } }),
      ),
    }),
  ).whereby({ depth: { max: 2 } });

  const built = new Fabricator(Tree);
  for (let i = 0; i < 10; i++) {
    const tree = built.fabricate();
    expect(tree.children.length).toBeLessThanOrEqual(2);
    for (const child of tree.children) {
      for (const grandchild of child.children) {
        expect(grandchild.children).toEqual([]);
      }
    }
  }
});

test("a built widen carries its source as [Children] and a trace that replays", () => {
  const { T, Fabricator } = initialize({ salt: "widen-trace" });

  const schema = T.widen(T.number.integer.whereby({ min: 0, max: 1e6 })).to(
    T.number,
  );
  const built = new Fabricator(schema);

  expect(built.trace).toBeDefined();
  expect(built[Children][Kind]).toBe("number");

  const replayed = new Fabricator(schema, built.trace);
  expect([replayed.fabricate(), replayed.fabricate()]).toEqual([
    built.fabricate(),
    built.fabricate(),
  ]);
});

test(".adapt(...) is additive to fabrication", () => {
  const { T, Fabricator } = initialize({ salt: "widen-adapt" });

  const adapter = { key: "test/dummy" as const, convert: () => "ok" };
  const schema = T.widen(T.always("hello"))
    .to(T.string)
    .adapt(adapter, () => "ok");

  expect(new Fabricator(schema).fabricate()).toBe("hello");
});

test("a widened T.omittable field may still be left out", () => {
  const { T, Fabricator } = initialize({ salt: "widen-omittable" });

  const built = new Fabricator(
    T.object({ tag: T.omittable(T.widen(T.always("a")).to(T.string)) }),
  );

  expect(built.fabricate({ tag: Omitted })).toEqual({});
});
