<div align="center">

<picture><img src="https://docs.ghostry.dev/logo.png" alt="ghostry" width="96" height="96"></picture>

# @ghostry/fabricator-census

**Take a census of real data; get `@ghostry/fabricator` schema suggestions.**

[![npm](https://img.shields.io/badge/npm-ffffff.svg?style=for-the-badge&color=000000&logo=npm&logoColor=CB3837)](https://www.npmjs.com/package/@ghostry/fabricator-census)
[![npmx](https://img.shields.io/badge/npmx-ffffff.svg?style=for-the-badge&color=000000&logo=data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNTMiIGhlaWdodD0iMTUzIiB2ZXJzaW9uPSIxLjEiIHZpZXdCb3g9IjAgMCAxNTMgMTUzIj4KICA8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNi43MDQgOS45ODI3KSI+CiAgICA8cGF0aCBkPSJtMC45MzQ3NiA5Ny4yMDVoMjQuMDgxdjIzLjY5M2gtMjQuMDgxeiIgZmlsbD0iI2ZmZiI+PC9wYXRoPgogICAgPHBhdGggZD0ibTEwMy4xMi05LjIzMDctMy42MjExIDEwLjI0Ni00Ni4zMDkgMTMxLTMuNjIxMSAxMC4yNDZoMTUuNTM3bDMuNjIxMS0xMC4yNDYgMTEuNzE3LTMzLjE0OCAzOC4yMTEtMTA4LjF6IiBmaWxsPSIjNTFjOGZjIj48L3BhdGg+CiAgPC9nPgo8L3N2Zz4K&logoColor=51C8FC)](https://npmx.dev/package/@ghostry/fabricator-census)
[![jsr](https://img.shields.io/badge/jsr-ffffff?style=for-the-badge&color=000000&logo=jsr&logoColor=F7DF1E)](https://jsr.io/@ghostry/fabricator-census)
[![github](https://img.shields.io/badge/github-ffffff?style=for-the-badge&color=000000&logo=github&logoColor=ffffff)](https://github.com/ghostry-dev/fabricator)
<picture><img alt="typescript" src="https://img.shields.io/badge/typescript-ffffff?style=for-the-badge&color=000000&logo=typescript&logoColor=3178C6"></picture>
<picture><img alt="bun" src="https://img.shields.io/badge/bun-ffffff?style=for-the-badge&color=000000&logo=bun&logoColor=FBF0DF"></picture>
<picture><img alt="node" src="https://img.shields.io/badge/node-ffffff?style=for-the-badge&color=000000&logo=nodedotjs&logoColor=5FA04E"></picture>
<picture><img alt="postgresql" src="https://img.shields.io/badge/postgresql-ffffff?style=for-the-badge&color=000000&logo=postgresql&logoColor=4169E1"></picture>

[**Documentation**](https://docs.ghostry.dev/fabricator) &nbsp;·&nbsp; [**Census guide**](https://docs.ghostry.dev/fabricator/guides/census) &nbsp;·&nbsp; [**API Reference**](https://docs.ghostry.dev/fabricator/reference/api)

</div>

> [!WARNING]
> v0 is in active development, and breaking changes occur frequently. Read the [changelog](https://docs.ghostry.dev/fabricator/changelog/fabricator-census) before every update.

A fabricator schema describes structure you already know. Realistic test data also needs the statistical shape of real data — how values are distributed, how often fields are missing or `null`, how long strings run and which characters they contain, which strings are really enums — and that shape is usually guessed. This package takes a census of a sample of real data and reports those statistics in fabricator's own vocabulary: `Distribution` variants, `whereby` ranges, `.weighted(...)` weights and string `composition`.

A companion entry point, `@ghostry/fabricator-census/postgres`, builds the PostgreSQL queries a census is fed from — statistically sized samples, catalog statistics and whole-table aggregates — without ever opening a connection. You run each query with your own driver.

A census keeps what it observed — frequencies, enum members, extremes and quantiles are the source's own values — so treat a census, and any schema written from it, as you would the data it was taken from.

## Install

```bash
npm install @ghostry/fabricator-census @ghostry/fabricator
```

`@ghostry/fabricator` is a peer dependency.

## Example

```ts
import { census, report } from "@ghostry/fabricator-census";

console.log(report(census.from(rows)));
// $.age   T.number.integer.whereby({ min: 18, max: 79, distribution: { kind: "normal", mean: 38.31, spread: 11.95 } }).admits({ min: -Infinity, max: Infinity })
// $.plan  T.enum.weighted([[3528, "free"], [1237, "pro"], [235, "team"]])
// …
```

The `whereby` ranges are what was observed, so they shape fabricated data. The `.admits(...)` call stops an adapter from turning them into validation limits, since real data can fall outside a sample. Pass `limits` — what each column accepts, such as a maximum length — and `.admits(...)` states those instead.

`rows` is any iterable of decoded values. From a PostgreSQL table, `collect` sizes and draws the sample through your own driver, gathers whole-table facts to merge over it, and decodes each column's declared limits from its type (`varchar(n)`, the integer types, `numeric(p, s)`):

```ts
import { collect } from "@ghostry/fabricator-census/postgres";

const { rows, facts, limits } = await collect(
  async (text, values) => (await client.query(text, values)).rows,
  { table: "users" },
);

console.log(report(census.from(rows, { facts, limits })));
```

See the [Census guide](https://docs.ghostry.dev/fabricator/guides/census) in the docs for reading the suggestions, how fits are scored, sampling methods, and what the queries cost.

## License

[MIT](LICENSE) © Patrick Rebsch
