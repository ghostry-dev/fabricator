import { Replace } from "../Types.ts";

/**
 * The definition an `object` schema's `.extend()`/`.derive()` produces: each
 * field of `$B` replaces the one of the same key in `$A` wholesale. Type only:
 * at runtime that is `object/Stages.ts`.
 *
 * A replaced field keeps its place and a new one follows `$A`'s, the order
 * `object/Registry.ts`'s `make` emits them in. Mapped over `keyof` with an `as`
 * filter rather than through `Omit`, whose key union would set the order
 * instead — see `object/Types.ts`'s `Fabricated`.
 */
export type ShallowMerge<$A, $B> = $B extends { [Replace]: true }
  ? { [$K in keyof $B as $K extends typeof Replace ? never : $K]: $B[$K] }
  : {
      [
        $K in keyof ($A & $B) as $K extends typeof Replace ? never : $K
      ]: $K extends keyof $B ? $B[$K] : $K extends keyof $A ? $A[$K] : never;
    };
