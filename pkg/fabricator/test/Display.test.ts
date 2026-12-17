/**
 * What an editor shows on hover, for the schemas in `fixtures/display.ts`. The
 * text comes from TypeScript 5's language service, the one most editors run,
 * over the fixture as a consumer compiles it: `@ghostry/fabricator` resolves
 * through `dist/`.
 *
 * `Equals` cannot pin any of this. Two types can be identical while one prints
 * as `string[]` and the other as `Fabricated<Schema<…>, …>`, and field order is
 * not part of a type's identity. See AGENTS.md's "What an editor prints" for
 * the rules each expectation below guards.
 *
 * @module
 */

import ts from "typescript-5";
import { describe, expect, test } from "./index.ts";

const PACKAGE = new URL("..", import.meta.url).pathname;
const FIXTURE = new URL("./fixtures/display.ts", import.meta.url).pathname;

type Hovers = { text: ReadonlyMap<string, string>; diagnostics: string[] };

let hovers: Hovers | undefined;

/** Quick info for every `export const`/`export type` in the fixture, once. */
function read(): Hovers {
  if (hovers) return hovers;

  const config = ts.getParsedCommandLineOfConfigFile(
    `${PACKAGE}tsconfig.json`,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  if (!config) throw new Error("tsconfig.json did not parse");

  const service = ts.createLanguageService({
    getScriptFileNames: () => [FIXTURE],
    getScriptVersion: () => "1",
    getScriptSnapshot: (file) => {
      const text = ts.sys.readFile(file);
      return text === undefined
        ? undefined
        : ts.ScriptSnapshot.fromString(text);
    },
    getCurrentDirectory: () => PACKAGE,
    getCompilationSettings: () => config.options,
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
  });

  const source = ts.sys.readFile(FIXTURE) ?? "";
  const text = new Map<string, string>();
  for (const match of source.matchAll(/export (?:const|type) (\w+)/g)) {
    const name = match[1]!;
    const position = match.index + match[0].length - name.length;
    const info = service.getQuickInfoAtPosition(FIXTURE, position);
    text.set(name, ts.displayPartsToString(info?.displayParts));
  }

  const diagnostics = service
    .getSemanticDiagnostics(FIXTURE)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));

  return (hovers = { text, diagnostics });
}

function hover(name: string): string | undefined {
  return read().text.get(name);
}

test("the fixture compiles", () => {
  expect(read().diagnostics).toEqual([]);
});

/**
 * A composite kind's value type is written out in its `Core`'s brand, so it
 * prints as the value rather than as `Fabricated<Schema<…>, …>`.
 */
describe("fabricated values print as plain types", () => {
  test.each([
    [
      "WrappersValue",
      `type WrappersValue = {
    nullable: number | null;
    nullish: boolean | null | undefined;
    undefinable: number | undefined;
    omittable?: number;
    optional?: number | undefined;
}`,
    ],
    [
      "CollectionsValue",
      `type CollectionsValue = {
    list: number[];
    ids: number[];
    pair: [number, boolean];
    map: Record<string, number>;
    nested: {
        inner: (number | null)[];
    };
}`,
    ],
    [
      "LeavesValue",
      `type LeavesValue = {
    constant: "x";
    big: bigint;
    choice: number | boolean;
    computed: number;
    empty: null;
    missing: undefined;
    key: symbol;
    opaque: Map<string, number>;
    when: Date;
    widened: string;
}`,
    ],
    ["WidenedValue", `type WidenedValue = number`],
    [
      "TreeValue",
      `type TreeValue = {
    value: number;
    children: ...[];
}`,
    ],
  ] as const)("%s", ({ row: [name, expected] }) => {
    expect(hover(name)).toBe(expected);
  });
});

/**
 * Required fields first, then those that may be absent, each group in the order
 * the fields were declared: never the order of a key union, which follows when
 * each string literal was first created anywhere in the program. The fixture's
 * field names are chosen so that union order and declaration order differ.
 */
describe("fields keep their declaration order", () => {
  test.each([
    [
      "DerivedValue",
      `type DerivedValue = {
    zeta: number;
    mu: string;
    beta: string;
    alpha?: number;
}`,
    ],
    [
      "ExtendedValue",
      `type ExtendedValue = {
    zeta: number;
    mu: string;
    gamma: boolean;
    alpha?: number;
}`,
    ],
    [
      "PickedValue",
      `type PickedValue = {
    zeta: number;
    mu: string;
}`,
    ],
    [
      "OmittedValue",
      `type OmittedValue = {
    mu: string;
    alpha?: number;
}`,
    ],
    [
      "PartialValue",
      `type PartialValue = {
    zeta: number;
    alpha?: number;
    mu?: string;
}`,
    ],
  ] as const)("%s", ({ row: [name, expected] }) => {
    expect(hover(name)).toBe(expected);
  });
});

/**
 * Each kind's schema prints under its own name (`<Kind>Schema`), and a bare
 * registry entry under its registry's name. An alias reached through an import
 * prints only the arguments written where it is named, so the default `{}`
 * adaptations argument is left out.
 */
describe("schemas print under their kind's name", () => {
  test.each([
    [
      "Name",
      `const Name: StringSchema<{
    whereby: Whereby;
}>`,
    ],
    [
      "Age",
      `const Age: NumberSchema<{
    integer: true;
    whereby: Whereby;
}>`,
    ],
    ["Score", "const Score: NumberRegistry"],
    ["Flag", "const Flag: BooleanSchema<{}>"],
    ["Joined", "const Joined: PastDateRegistry"],
    [
      "Contact",
      `const Contact: ObjectSchema<{
    readonly name: StringSchema<{
        whereby: Whereby;
    }>;
    readonly email: OptionalSchema<StringSchema<{
        whereby: Whereby;
    }>>;
    readonly tags: ArraySchema<EnumSchema<readonly [readonly [number, "a"], readonly [number, "b"]]>>;
}>`,
    ],
    [
      "built",
      `const built: ObjectFabricator<ObjectSchema<{
    readonly name: StringSchema<{
        whereby: Whereby;
    }>;
    readonly email: OptionalSchema<StringSchema<{
        whereby: Whereby;
    }>>;
    readonly tags: ArraySchema<EnumSchema<readonly [readonly [number, "a"], readonly [number, "b"]]>>;
}>>`,
    ],
    [
      "Wrappers",
      `const Wrappers: ObjectSchema<{
    readonly nullable: NullableSchema<NumberRegistry>;
    readonly nullish: NullishSchema<BooleanSchema<{}>>;
    readonly undefinable: UndefinableSchema<NumberRegistry>;
    readonly omittable: OmittableSchema<NumberRegistry>;
    readonly optional: OptionalSchema<NumberRegistry>;
}>`,
    ],
    [
      "Collections",
      `const Collections: ObjectSchema<{
    readonly list: ArraySchema<NumberRegistry>;
    readonly ids: ArraySchema<IntegerRegistry>;
    readonly pair: TupleSchema<readonly [NumberRegistry, BooleanSchema<{}>]>;
    readonly map: RecordSchema<StringSchema<{
        whereby: Whereby;
    }>, NumberRegistry>;
    readonly nested: ObjectSchema<{
        readonly inner: ArraySchema<NullableSchema<NumberRegistry>>;
    }>;
}>`,
    ],
    [
      "Leaves",
      `const Leaves: ObjectSchema<{
    readonly constant: AlwaysSchema<"x">;
    readonly big: BigintSchema<{
        whereby: Whereby;
    }>;
    readonly choice: ChoiceSchema<readonly [readonly [number, NumberRegistry], readonly [number, BooleanSchema<{}>]]>;
    readonly computed: ComputeSchema<readonly [NumberRegistry, NumberRegistry], NumberRegistry>;
    readonly empty: NullSchema;
    readonly missing: UndefinedSchema;
    readonly key: SymbolRegistry;
    readonly opaque: OpaqueSchema<...>;
    readonly when: FutureDateRegistry;
    readonly widened: WidenSchema<...>;
}>`,
    ],
    ["Widened", `const Widened: WidenSchema<IntegerRegistry, NumberRegistry>`],
    /**
     * `.derive` and `.extend` name `$Adaptations` in what they return, so its
     * `{}` prints at that level.
     */
    [
      "Derived",
      `const Derived: ObjectSchema<{
    readonly zeta: DeriveSchema<{
        zeta: number;
        mu: string;
        alpha?: number;
    }, NumberRegistry>;
    readonly alpha: OmittableSchema<NumberRegistry>;
    readonly mu: StringSchema<{
        whereby: Whereby;
    }>;
    readonly beta: DeriveSchema<{
        mu: string;
    }, StringRegistry>;
}, {}>`,
    ],
    [
      "Picked",
      `const Picked: ObjectSchema<{
    readonly zeta: NumberRegistry;
    readonly mu: StringSchema<{
        whereby: Whereby;
    }>;
}>`,
    ],
    [
      "Partial",
      `const Partial: ObjectSchema<{
    readonly zeta: NumberRegistry;
    readonly alpha: OmittableSchema<NumberRegistry>;
    readonly mu: PartialSchema<StringSchema<{
        whereby: Whereby;
    }>>;
}>`,
    ],
    [
      "Tree",
      `const Tree: RecursiveSchema<ObjectSchema<{
    readonly value: NumberRegistry;
    readonly children: ArraySchema<SelfSchema>;
}>>`,
    ],
  ] as const)("%s", ({ row: [name, expected] }) => {
    expect(hover(name)).toBe(expected);
  });
});

/**
 * `persister` writes its result's signature out, so a create function prints
 * what it takes and resolves to rather than an alias over the whole schema.
 */
describe("a create function's hover shows its parameters and result", () => {
  test.each([
    [
      "createSaved",
      `const createSaved: (overrides?: {
    readonly name?: string;
    readonly nick?: number | typeof Omitted;
} | undefined) => Promise<string>`,
    ],
    [
      "createSavedIn",
      `const createSavedIn: (overrides: {
    readonly name?: string;
    readonly nick?: number | typeof Omitted;
} | undefined, tx: Transaction) => Promise<{
    key: string;
}>`,
    ],
    ["createMany", `const createMany: () => Promise<number>`],
  ] as const)("%s", ({ row: [name, expected] }) => {
    expect(hover(name)).toBe(expected);
  });
});
