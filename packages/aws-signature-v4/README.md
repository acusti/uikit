# @acusti/aws-signature-v4

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/aws-signature-v4)](https://npmx.dev/package/@acusti/aws-signature-v4)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/aws-signature-v4)](https://bundlebadge.acusti.ca/package/@acusti/aws-signature-v4)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/aws-signature-v4)](https://npmx.dev/package/@acusti/aws-signature-v4)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/aws-signature-v4)](https://npmx.dev/package/@acusti/aws-signature-v4)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/aws-signature-v4)](https://npmx.dev/package/@acusti/aws-signature-v4)

`aws-signature-v4` signs an HTTP request for AWS with [Signature Version
4][aws sigv4] (SigV4): you give it the request’s URL, its fetch options and
your AWS credentials, and it returns the headers to send, `authorization`
included. It’s in maintenance mode: still published and fixed for bugs and
compatibility issues, but no longer under active development. It’s the
signer behind [@acusti/appsync-fetch][].

It has no dependencies and uses the built-in WebCrypto API, so it runs in
Node 20 or later, browsers, Deno, Bun and workers. It signs requests with
headers, the way AppSync and other JSON APIs take them; for presigned URLs
or a signer AWS maintains, use [aws4fetch][] or Smithy’s
[`@smithy/signature-v4`][smithy].

[aws sigv4]:
    https://docs.aws.amazon.com/general/latest/gr/signature-version-4.html
[@acusti/appsync-fetch]:
    https://github.com/acusti/uikit/tree/main/packages/appsync-fetch
[aws4fetch]: https://www.npmjs.com/package/aws4fetch
[smithy]: https://www.npmjs.com/package/@smithy/signature-v4

## Installation

```bash
npm install @acusti/aws-signature-v4
```

## Quick Start

With no `REGION` environment variable set, the region comes from the URL
here (see [Region and service](#region-and-service)), and the service
defaults to `'appsync'`:

```ts
import { getHeadersWithAuthorization } from '@acusti/aws-signature-v4';

const resource =
    'https://example1234.appsync-api.us-west-2.amazonaws.com/graphql';
const body = JSON.stringify({
    query: 'query { listItems { items { id } } }',
});

const headers = await getHeadersWithAuthorization(
    resource,
    { body, method: 'POST' },
    {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
        sessionToken: process.env.AWS_SESSION_TOKEN,
    },
);

const response = await fetch(resource, { body, headers, method: 'POST' });
```

### Key Exports

- **`getHeadersWithAuthorization`**
  (`(resource, fetchOptions, awsOptions) => Promise<Record<string, string>>`):
  Signs a request and returns its headers with `authorization` and
  `x-amz-date` added.
- **`AWSOptions`** (type): The credentials, plus an optional `region` and
  `service`.
- **`getRegionFromResource`** (`(resource: string) => string`): The region
  in an `amazonaws.com` URL, or `''`.
- **`getCanonicalString`** (`(resource, fetchOptions) => Promise<string>`):
  The canonical request that gets signed, for debugging a signature AWS
  rejects.

## Usage

### What it changes in the headers

`getHeadersWithAuthorization` changes `fetchOptions.headers` in place and
returns that same object (or a new one if you passed none). It:

- sets `x-amz-date` to the signing time, and `x-amz-security-token` when
  you pass a `sessionToken`
- sets `accept: */*` and `content-type: application/json; charset=UTF-8`
  unless they’re already there
- sets `x-amz-content-sha256: UNSIGNED-PAYLOAD` when `body` isn’t a string
  (or there’s no body), and signs the payload as `UNSIGNED-PAYLOAD`
- deletes any `date` header, and replaces any `authorization` header
- signs a `host` header taken from the URL, but leaves it out of the
  result, since fetch sets it

Every header in the object is signed, so add your own headers before you
sign, and send the result unchanged. Use a plain object with lowercase
header names: the checks above look for lowercase names, so a
`Content-Type` header ends up beside a second `content-type`, and both are
signed.

### Region and service

The region is the `region` option if you pass one. Otherwise it’s the
`REGION` environment variable, then the region in the URL’s host
(`us-west-2` in `….appsync-api.us-west-2.amazonaws.com`), then
`AWS_REGION`, which Lambda sets. The URL’s region comes before `AWS_REGION`
because it’s the one the request has to be signed for. Both variables are
read on each call. If none of them gives a region, the request is signed
with an empty one and AWS rejects it; nothing throws.

`service` defaults to `'appsync'`. For any other AWS service, pass its
signing name.

## API Reference

### getHeadersWithAuthorization

```ts
function getHeadersWithAuthorization(
    resource: string,
    fetchOptions: {
        headers?: Record<string, string>;
        signal?: AbortSignal;
    } & Omit<RequestInit, 'headers' | 'signal'>,
    awsOptions: AWSOptions,
): Promise<Record<string, string>>;
```

- `resource`: the full request URL. Its path and query string are signed.
- `fetchOptions`: the fetch options you’ll send, with `headers` as a plain
  object. `method` and a string `body` are signed. Set `method`: it isn’t
  defaulted, and a request signed without one doesn’t match what fetch
  sends.
- `awsOptions`: credentials, `region` and `service`; see
  [AWSOptions](#awsoptions).

It resolves with the headers object described in
[What it changes in the headers](#what-it-changes-in-the-headers).

### AWSOptions

```ts
type AWSOptions = {
    accessKeyId: string;
    region?: string;
    secretAccessKey: string;
    service?: string;
    sessionToken?: string;
};
```

- `accessKeyId`, `secretAccessKey`: the credentials to sign with.
- `region`: see [Region and service](#region-and-service).
- `service`: the service’s signing name. Default `'appsync'`.
- `sessionToken`: sent as `x-amz-security-token` and signed, for temporary
  credentials such as a Lambda’s.

### Lower-level functions

```ts
function getAuthorizationHeader(payload: {
    accessKeyId: string;
    algorithm: string;
    scope: string;
    signature: string;
    signedHeaders: string;
}): string;
function getCanonicalHeaders(headers: Record<string, string>): string;
function getCanonicalString(
    resource: string,
    fetchOptions: {
        headers: Record<string, string>;
        signal?: AbortSignal;
    } & Omit<RequestInit, 'headers' | 'signal'>,
): Promise<string>;
function getCredentialScope(payload: {
    dateString: string;
    region: string;
    service: string;
}): string;
function getRegionFromResource(resource: string): string;
function getSignature(
    signingKey: string | Uint8Array,
    stringToSign: string,
): Promise<string>;
function getSignedHeaders(headers: Record<string, string>): string;
function getSigningKey(payload: {
    dateString: string;
    region: string;
    secretAccessKey: string;
    service: string;
}): Promise<string | Uint8Array<ArrayBuffer>>;
function getStringToSign(payload: {
    algorithm: string;
    canonicalString: string;
    dateTimeString: string;
    scope: string;
}): Promise<string>;
```

The steps `getHeadersWithAuthorization` is built from, exported for
debugging and for signing a request by hand:

- `getAuthorizationHeader`: the `authorization` header value.
- `getCanonicalHeaders`: one `name:value` line per header, names lowercased
  and sorted, values trimmed with inner runs of whitespace collapsed.
- `getCanonicalString`: the canonical request: method, path, sorted query
  string, canonical headers, signed header names and payload hash.
- `getCredentialScope`: `<dateString>/<region>/<service>/aws4_request`.
- `getRegionFromResource`: the label before `amazonaws.com` in the URL’s
  host when there are two or more before it (`us-west-2`), or else `''`.
- `getSignature`: the hex-encoded HMAC-SHA256 of `stringToSign`.
- `getSignedHeaders`: the lowercased, sorted header names joined with `;`.
- `getSigningKey`: the key derived from the secret, date, region and
  service.
- `getStringToSign`: the string to sign: algorithm, timestamp, scope and
  the hash of the canonical request.
