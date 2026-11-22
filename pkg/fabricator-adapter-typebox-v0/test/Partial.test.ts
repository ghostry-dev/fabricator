import { initialize } from "@ghostry/fabricator";
import { toTypeBox } from "@ghostry/fabricator-adapter-typebox-v0";
import { Value } from "@sinclair/typebox/value";
import { expect, test } from "./index.ts";

function setup(salt: string) {
  const instance = initialize({ salt });
  const { T } = instance;

  const User = T.object({
    id: T.number.integer.whereby({ min: 1, max: 100 }),
    first: T.string.whereby({ length: { min: 1, max: 8 } }),
    last: T.string.whereby({ length: { min: 1, max: 8 } }),
  }).refine(({ compute }) => ({
    name: compute(T.string)
      .from(["first", "last"])
      .as(({ fabricated }) => `${fabricated.first} ${fabricated.last}`),
  }));

  return { ...instance, User };
}

test("a partial schema converts with every property optional, a computed one through its source", () => {
  const { T, Fabricator, User } = setup("typebox-partial");

  const partial = T.partial(User);
  const converted = toTypeBox(partial);
  const strict = { ...converted, additionalProperties: false };

  expect(Object.keys(converted.properties)).toEqual([
    "id",
    "first",
    "last",
    "name",
  ]);
  expect(converted.required).toBeUndefined();
  expect(converted.properties.name.type).toBe("string");

  const built = new Fabricator(partial);
  for (let i = 0; i < 100; i++) {
    expect(Value.Check(strict, built.fabricate())).toBe(true);
  }
  expect(Value.Check(strict, {})).toBe(true);
});

test("a key list leaves the other properties required", () => {
  const { T, User } = setup("typebox-partial-keys");

  const converted = toTypeBox(T.partial(User, ["name"]));

  expect(converted.required as unknown).toEqual(["id", "first", "last"]);
});
