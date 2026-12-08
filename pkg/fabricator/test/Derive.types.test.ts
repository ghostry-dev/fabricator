import { initialize } from "@ghostry/fabricator";
import { Meta } from "@ghostry/fabricator/internal";
import type { Equals, Expect } from "@ghostry/harness";

const { T, Fabricator } = initialize();

const Greeted = T.object({
  name: T.string.whereby({ length: { max: 8 } }),
  age: T.number.integer,
  note: T.string.whereby({ length: { max: 8 } }),
}).derive(({ derive }) => ({
  greeting: derive(T.string)
    .from(["name"])
    .as(({ name }) => `hi ${name}`),
}));

/**
 * A derived entry can only enter through `.derive()`. Wrapped, since each call
 * also throws `DerivedFieldOutsideDeriveError` when run.
 */
const greeting = Greeted[Meta].definition.greeting;
void (() => {
  // @ts-expect-error a derived field placed by `T.object`.
  T.object({ greeting });
  // @ts-expect-error a derived field returned from `.extend`.
  Greeted.extend(({ base }) => ({ alias: base.greeting }));
});

/** A field a derived field reads keeps its type; any other may change. */
Greeted.extend(() => ({ name: T.always("grace") }));
// @ts-expect-error `name` is read by `greeting`, which takes a string.
Greeted.extend(() => ({ name: T.number.integer }));
Greeted.extend(() => ({ note: T.number.integer }));

/** A field read by a derived field keeps the type that field takes. */
const Summed = T.object({ a: T.number.integer, b: T.number.integer }).derive(
  ({ derive }) => ({
    sum: derive(T.number)
      .from(["a", "b"])
      .as(({ a, b }) => a + b),
  }),
);
// @ts-expect-error `b` is read by `sum`.
Summed.extend(() => ({ b: T.string.whereby({ length: { max: 8 } }) }));
Summed.extend(() => ({ c: T.string.whereby({ length: { max: 8 } }) }));

/** A field that replaced its own key reads the previous version, untouched. */
const Shouted = T.object({
  name: T.string.whereby({ length: { max: 8 } }),
}).derive(({ derive }) => ({
  name: derive(T.string)
    .from(["name"])
    .as(({ name }) => name.toUpperCase()),
}));
Shouted.extend(() => ({ name: T.number.integer }));

/**
 * A field a derived field requires cannot become one that may be left out,
 * though its value type is unchanged. One nothing reads, one only its own
 * replacement reads, and one its readers already take as optional can.
 */
// @ts-expect-error `greeting` requires `name`.
Greeted.extend(() => ({ name: T.omittable(T.always("grace")) }));
// @ts-expect-error `greeting` requires `name`.
Greeted.extend(() => ({ name: T.optional(T.always("grace")) }));
Greeted.extend(() => ({ note: T.omittable(T.always("x")) }));
Shouted.extend(() => ({ name: T.omittable(T.always("x")) }));

const Loose = T.object({ name: T.omittable(T.always("ada")) }).derive(
  ({ derive }) => ({
    greeting: derive(T.string)
      .from(["name"])
      .as(({ name }) => `hi ${name ?? "you"}`),
  }),
);
Loose.extend(() => ({ name: T.omittable(T.always("ada")) }));
Loose.rebase({ name: T.omittable(T.always("ada")) });

/** A required key whose value may be `undefined` is still required. */
const Unset = T.object({ name: T.undefinable(T.always("ada")) }).derive(
  ({ derive }) => ({
    greeting: derive(T.string)
      .from(["name"])
      .as(({ name }) => `hi ${name ?? "you"}`),
  }),
);
// @ts-expect-error `greeting` requires `name`, which may be `undefined`.
Unset.extend(() => ({ name: T.omittable(T.undefinable(T.always("ada"))) }));

/* -------------------------------------------------------------------------- */
/*  `.rebase()`: typed against what the schema's derived fields read.          */
/* -------------------------------------------------------------------------- */

const Staged = T.object({
  name: T.enum.uniform(["ada", "grace"]),
  note: T.string.whereby({ length: { max: 8 } }),
})
  .derive(({ derive }) => ({
    greeting: derive(T.string)
      .from(["name"])
      .as(({ name }) => `hi ${name}`),
    tag: derive(T.enum.uniform(["x", "y"]))
      .from([])
      .as(() => "x" as const),
  }))
  .derive(({ derive }) => ({
    name: derive(T.string)
      .from(["name"])
      .as(({ name }) => name.toUpperCase()),
  }));

const rebasedName = new Fabricator(
  Staged.rebase({ name: T.always("ada") }),
).fabricate();
/** A derived field reading its own key keeps its type: its input changed. */
const keepsDerived: Expect<Equals<typeof rebasedName.name, string>> = true;
void keepsDerived;

/** Wrapped, since a rejected rebase also throws when run. */
void (() => {
  // @ts-expect-error `name` is read as `"ada" | "grace"`.
  Staged.rebase({ name: T.number.integer });
  // @ts-expect-error `nope` is not a field.
  Staged.rebase({ nope: T.always(1) });
  // @ts-expect-error a derived field passed to `.rebase`.
  Staged.rebase({ note: Staged[Meta].definition.greeting });
  // @ts-expect-error `greeting`, and the `name` that replaced it, require `name`.
  Staged.rebase({ name: T.omittable(T.always("ada")) });
});

/** A plain field nothing replaced takes the rebased type. */
const rebasedNote = new Fabricator(
  Staged.rebase({ note: T.number.integer }),
).fabricate();
const takesRebase: Expect<Equals<typeof rebasedNote.note, number>> = true;
void takesRebase;

/** Any other derived field is either. */
const rebasedTag = new Fabricator(
  Staged.rebase({ tag: T.always("z") }),
).fabricate();
const either: Expect<Equals<typeof rebasedTag.tag, "x" | "y" | "z">> = true;
void either;

/** A hidden key a kept derived field reads can be rebased, checked by it. */
const Picked = T.pick(Staged, ["greeting"]);
const rebasedHidden = new Fabricator(
  Picked.rebase({ name: T.always("ada") }),
).fabricate();
const staysHidden: Expect<Equals<keyof typeof rebasedHidden, "greeting">> =
  true;
void staysHidden;
void (() => {
  // @ts-expect-error `greeting` reads `name` as `"ada" | "grace"`.
  Picked.rebase({ name: T.number.integer });
  // @ts-expect-error nothing kept reads `note`, so it is not there.
  Picked.rebase({ note: T.always("x") });
  // @ts-expect-error `greeting` requires the hidden `name`.
  Picked.rebase({ name: T.omittable(T.always("ada")) });
});

/* -------------------------------------------------------------------------- */
/*  `.from([...])` is required before `.as`, for `derive` and `T.compute`.     */
/* -------------------------------------------------------------------------- */

void (() => {
  T.object({ a: T.number }).derive(({ derive }) => ({
    // @ts-expect-error a derived field names what it reads with `.from`.
    b: derive(T.number).as(() => 1),
  }));
  // @ts-expect-error `T.compute` names its inputs with `.from`.
  T.compute(T.number).as(() => 1);
});
