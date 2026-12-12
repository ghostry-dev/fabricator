import type {
  Kind,
  Meta,
  Primitive,
  Produced,
  Produces,
  Fabricated,
} from "@ghostry/fabricator/internal";
import type { Equals, Expect } from "@ghostry/harness";

/* -------------------------------------------------------------------------- */
/*  `Fabricated` threads a `$Bindings` tuple — a substitution slot for a self-     */
/*  reference, not a parameter of the schema the way `$Definition`/`$Value`    */
/*  are — and every composite kind forwards its own `this["bindings"]` into    */
/*  its children. That threading is what makes a type-level fixed point       */
/*  possible: a schema node whose `[Produces]` reads `bindings[0]` closes the  */
/*  loop, so a self-referential alias resolves instead of collapsing to        */
/*  `unknown`. Nothing consumes it yet — these assertions are the only thing   */
/*  standing between the mechanism and a silent revert.                       */
/*                                                                            */
/*  Three traps, each of which cost an iteration to find:                     */
/*   - `Fabricated` must read `[Produces]` by INDEXED ACCESS. The conditional     */
/*     `infer` form fails with TS2615, because the bindings don't collapse.    */
/*   - It must strip the optional modifier's `undefined` off the BOX          */
/*     (`Produced<…>`), never off a value type. Unboxed, the *legitimate*     */
/*     `undefined` in `nullish`/`undefinable`/`optional`/`T.undefined` goes   */
/*     with it whenever the reader compiles without                           */
/*     `exactOptionalPropertyTypes`. `Nullish`/`Undefinable` are asserted     */
/*     below for exactly that reason; `Fabricated.types.test.ts` is the fuller   */
/*     account.                                                               */
/*   - The `$Schema extends …` guard must live inside, not as a constraint on  */
/*     the parameter: constraining it forces `[Produces]` onto `AnySchema`,    */
/*     which changes variance and breaks `.as`'s contravariant check.          */
/*                                                                            */
/*  Each composite's `Core` must stay an `interface` for `this["bindings"]` to */
/*  exist at all — reverting one to a `type` alias silently breaks threading   */
/*  for that kind, which is what these catch.                                  */
/* -------------------------------------------------------------------------- */

/**
 * Stands in for the `self` kind. Borrows `always`'s tag purely to satisfy
 * `AnySchema`; only `[Produces]` matters here, and `Fabricated` reads nothing
 * else.
 */
interface SelfCore {
  [Kind]: "always";
  [Meta]: Record<string, never>;
  bindings?: unknown[];
  readonly [Produces]?: Produced<NonNullable<this["bindings"]>[0]>;
}

/** The fixed point, mirroring TypeBox's `RecursiveStatic`. */
type RecursiveValue<$Body> = Fabricated<$Body, [RecursiveValue<$Body>]>;

type Body = Primitive.object.Core<{
  arr: Primitive.array.Core<SelfCore>;
  tup: Primitive.tuple.Core<readonly [SelfCore, Primitive.number.Core]>;
  rec: Primitive.record.Core<Primitive.string.Core, SelfCore>;
  cho: Primitive.choice.Core<readonly [readonly [1, SelfCore]]>;
  der: Primitive.compute.Core<readonly [Primitive.number.Core], SelfCore>;
  wid: Primitive.widen.Core<Primitive.number.Core, SelfCore>;
  nul: Primitive.nullable.Core<SelfCore>;
  nsh: Primitive.nullish.Core<SelfCore>;
  und: Primitive.undefinable.Core<SelfCore>;
}>;

type R = RecursiveValue<Body>;

export type ThreadingAssertions = [
  /** It resolves at all, rather than collapsing to `unknown`/`any`. */
  Expect<Equals<Equals<R, unknown>, false>>,
  Expect<Equals<Equals<R, any>, false>>,

  /** Every composite forwards bindings to its children. */
  Expect<Equals<R["arr"], R[]>>,
  Expect<Equals<R["tup"], [R, number]>>,
  Expect<Equals<R["rec"], Record<string, R>>>,
  Expect<Equals<R["cho"], R>>,
  Expect<Equals<R["der"], R>>,
  Expect<Equals<R["wid"], R>>,
  Expect<Equals<R["nul"], R | null>>,

  /**
   * The boxed-read cases: these kinds' value types legitimately contain
   * `undefined`, which must survive.
   */
  Expect<Equals<R["nsh"], R | null | undefined>>,
  Expect<Equals<R["und"], R | undefined>>,

  /** And it stays precise several levels down, not just at the first hop. */
  Expect<Equals<R["arr"][number]["arr"][number]["nul"], R | null>>,
  Expect<Equals<R["rec"][string]["tup"], [R, number]>>,
];

/* -------------------------------------------------------------------------- */
/*  Non-recursive schemas must resolve exactly as they did before, via the     */
/*  default `$Bindings = []`. This is the "no user-visible change" guarantee.  */
/* -------------------------------------------------------------------------- */

export type UnchangedAssertions = [
  Expect<
    Equals<
      Fabricated<
        Primitive.object.Core<{
          a: Primitive.number.Core;
          b: Primitive.array.Core<Primitive.string.Core>;
        }>
      >,
      { a: number; b: string[] }
    >
  >,
  Expect<
    Equals<
      Fabricated<Primitive.nullish.Core<Primitive.number.Core>>,
      number | null | undefined
    >
  >,
  Expect<
    Equals<
      Fabricated<Primitive.undefinable.Core<Primitive.string.Core>>,
      string | undefined
    >
  >,
  Expect<
    Equals<
      Fabricated<
        Primitive.tuple.Core<
          readonly [Primitive.number.Core, Primitive.string.Core]
        >
      >,
      [number, string]
    >
  >,
  Expect<
    Equals<
      Fabricated<
        Primitive.compute.Core<
          readonly [Primitive.number.Core],
          Primitive.string.Core
        >
      >,
      string
    >
  >,
  Expect<
    Equals<
      Fabricated<
        Primitive.widen.Core<Primitive.number.Core, Primitive.string.Core>
      >,
      string
    >
  >,
];
