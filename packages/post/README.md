# @acusti/post

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/post)](https://npmx.dev/package/@acusti/post)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/size/@acusti/post)](https://npmx.dev/package/@acusti/post)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/post)](https://npmx.dev/package/@acusti/post)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/post)](https://npmx.dev/package/@acusti/post)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/post)](https://npmx.dev/package/@acusti/post)

`post` sends an HTTP request from Node with a fetch-like call and resolves
with the parsed JSON response. It defaults to `POST` and takes a GraphQL
`query` and `variables` in place of a body. It’s in maintenance mode: still
published and fixed for bugs and compatibility issues, but no longer under
active development. It’s the transport behind [@acusti/appsync-fetch][].

It runs on Node’s `http` and `https` modules, with no dependencies, so it
doesn’t work in browsers or workers. For anything beyond a JSON request and
a JSON response, such as streaming, redirects or binary bodies, use Node’s
built-in `fetch`.

[@acusti/appsync-fetch]:
    https://github.com/acusti/uikit/tree/main/packages/appsync-fetch

## Installation

```bash
npm install @acusti/post
```

## Quick Start

```ts
import { post } from '@acusti/post';

type CountryResult = {
    data?: { country: { name: string; native: string } };
    errors?: Array<{ message: string }>;
};

const result = await post<CountryResult>(
    'https://countries.trevorblades.com/graphql',
    {
        query: `
        query Country($code: ID!) {
            country(code: $code) {
                name
                native
            }
        }
    `,
        variables: { code: 'MX' },
    },
);

console.log(result.data?.country.native);
```

### Key Options

- **`query`** (`string`): A GraphQL query, sent with `variables` as the
  JSON body. Pass `query` or `body`, not both.
- **`variables?`** (`object`): The query’s variables.
- **`body`** (`string`): The request body as is, when there’s no `query`.
- **`headers?`** (`Record<string, string>`): Request headers.
  `content-type` defaults to `application/json; charset=UTF-8`.
- **`method?`** (`string`, default `'POST'`): The HTTP method.
- **`signal?`** (`AbortSignal`): Aborts the request.

## Usage

### What it sends

- Header names are lowercased.
- `content-length` is computed from the body unless you pass one (but see
  [Caveats](#caveats) for non-ASCII bodies).
- `query` is trimmed, and each line break followed by spaces becomes a
  single space. The body is `{"query": …}`, with `"variables"` added when
  you pass `variables`.
- The URL has to start with `http:` or `https:`; anything else throws a
  `TypeError`.
- The rest of the options go to Node’s `http.request` as they are.

### Responses

A response with a status below 400 resolves with its body parsed as JSON. A
204, or a 200 with `content-length: 0`, resolves with `{}`. Any other
response below 400 whose body isn’t JSON, such as an HTML page, throws an
`Error` whose message names the status. Redirects aren’t followed.

### Errors

A response with a status of 400 or more throws an `Error` with three extra
properties:

- `response`: Node’s `IncomingMessage`, so `error.response.statusCode` is
  the status
- `responseText`: the body as text, or the status message if the body is
  empty
- `responseJSON`: the body parsed as JSON, when it is JSON

The message includes the status code. For a GraphQL error response, read
the errors from `responseJSON.errors` rather than from the message:

```ts
import { post } from '@acusti/post';

type GraphQLErrorBody = { errors?: Array<{ message: string }> };

try {
    await post('https://example.com/graphql', {
        query: 'query { viewer { id } }',
    });
} catch (error) {
    const { responseJSON } = error as { responseJSON?: GraphQLErrorBody };
    for (const { message } of responseJSON?.errors ?? []) {
        console.error(message);
    }
}
```

## API Reference

### post

```ts
function post<ResponseJSON>(
    url: string,
    options: FetchOptions,
): Promise<ResponseJSON>;
```

- `url`: an `http:` or `https:` URL.
- `options`: `query` and `variables`, or `body`, plus fetch’s other
  options; see [Types](#types).

`ResponseJSON` types the parsed response; it isn’t checked at runtime.

### getBodyFromQuery

```ts
function getBodyFromQuery(options: FetchOptionsWithQuery): string;
```

Returns the JSON body `post` sends for a `query` and its `variables`.

### getRequestOptionsAndBody

```ts
function getRequestOptionsAndBody(options: FetchOptions): {
    body: string;
    requestOptions: { headers: FetchHeaders; signal?: AbortSignal } & Omit<
        RequestInit,
        'headers' | 'signal'
    >;
};
```

Returns the body and the options `post` passes to `http.request`: the
headers lowercased with `content-length` and `content-type` filled in, and
`method` defaulted to `'POST'`. [@acusti/appsync-fetch][] uses it to sign
the request before sending it.

### Types

```ts
type FetchHeaders = Record<string, string>;

type FetchOptions = FetchOptionsWithBody | FetchOptionsWithQuery;

type FetchOptionsWithBody = {
    body: string;
    headers?: FetchHeaders;
    signal?: AbortSignal;
} & Omit<RequestInit, 'body' | 'headers' | 'signal'>;

type FetchOptionsWithQuery = {
    body?: never;
    headers?: FetchHeaders;
    query: string;
    signal?: AbortSignal;
    variables?: object;
} & Omit<RequestInit, 'body' | 'headers' | 'signal'>;
```

All four are exported as types.

## Caveats

`content-length` is computed from the body’s string length, which is
shorter than its length in bytes when it has non-ASCII characters (such as
`'México'` in `variables`). The server then reads a cut-off body and
rejects the request. For such a body, build it yourself and pass its byte
length:

```ts
import { getBodyFromQuery, post } from '@acusti/post';

const body = getBodyFromQuery({
    query: 'query Search($name: String!) { search(name: $name) { id } }',
    variables: { name: 'México' },
});

await post('https://example.com/graphql', {
    body,
    headers: { 'content-length': String(Buffer.byteLength(body)) },
});
```
