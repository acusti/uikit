import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { post } from './index.js';

// To find open GraphQL APIs for testing:
// https://www.apollographql.com/blog/community/backend/8-free-to-use-graphql-apis-for-your-projects-and-demos/
const URL = 'https://countries.trevorblades.com/graphql';

describe('post', () => {
    it('performs a POST request to a GraphQL API for a List query and returns the response as JSON', async () => {
        const result = await post<{
            data?: {
                countries: Array<{ capital: string; emoji: string; name: string }>;
            };
            errors?: Array<{ message: string }>;
        }>(URL, {
            query: `query {
              countries {
                name
                capital
                emoji
              }
            }`,
        });

        const first = result.data!.countries[0];
        expect(first.name.length).toBeGreaterThan(1);
        expect(first.capital.length).toBeGreaterThan(1);
        expect(first.emoji).toBeTruthy();
    });

    it('performs a POST request to a GraphQL API for a Get query and returns the response as JSON', async () => {
        const result = await post<{
            data?: {
                country: {
                    languages: Array<{
                        code: string;
                        name: string;
                    }>;
                    name: string;
                    native: string;
                };
            };
            errors?: Array<{ message: string }>;
        }>(URL, {
            query: `query {
              country(code: "MX") {
                name
                native
                languages {
                  code
                  name
                }
              }
            }`,
        });

        const country = result.data!.country;
        expect(country.name).toBe('Mexico');
        expect(country.native).toBe('México');
        expect(country.languages[0].code).toBe('es');
    });
});

// a local server stands in for the remote API, so these tests make no network
// requests; each test sets how it answers and reads back what it received
describe('post against a local server', () => {
    let handleRequest = (_body: string, response: ServerResponse) => {
        response.writeHead(500).end();
    };
    let receivedBody = '';
    let localURL = '';
    const server = createServer((request: IncomingMessage, response: ServerResponse) => {
        const chunks: Array<Buffer> = [];
        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
            receivedBody = Buffer.concat(chunks).toString('utf8');
            handleRequest(receivedBody, response);
        });
    });

    beforeAll(async () => {
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address() as AddressInfo;
        localURL = `http://127.0.0.1:${port}/graphql`;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    const respondWith = (statusCode: number, body: string) => {
        handleRequest = (_body, response) => {
            response.writeHead(statusCode, { 'content-type': 'application/json' });
            response.end(body);
        };
    };

    const getErrorMessage = async (options: Parameters<typeof post>[1]) => {
        try {
            await post(localURL, options);
        } catch (error) {
            return (error as Error).message;
        }
        throw new Error('expected post to throw');
    };

    it('sends a body with multi-byte characters whole', async () => {
        handleRequest = (body, response) => {
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(body);
        };
        const variables = { name: 'México 🇲🇽 Ελλάδα' };
        const result = await post<{ variables: typeof variables }>(localURL, {
            query: 'query Country($name: String) { country(name: $name) { code } }',
            variables,
        });
        expect(result.variables).toEqual(variables);
        expect(JSON.parse(receivedBody)).toEqual(result);
    });

    it('puts a single GraphQL error message after the HTTP status', async () => {
        respondWith(400, JSON.stringify({ errors: [{ message: 'Bad thing' }] }));
        expect(await getErrorMessage({ query: '{ x }' })).toBe(
            'Received 400 response: Bad thing',
        );
    });

    it('puts every GraphQL error message after the HTTP status, one per line', async () => {
        respondWith(
            400,
            JSON.stringify({
                errors: [{ message: 'Bad thing' }, { message: 'Worse thing' }],
            }),
        );
        expect(await getErrorMessage({ query: '{ x }' })).toBe(
            'Received 400 response: Bad thing\nWorse thing',
        );
    });

    it('keeps the response text as the message when the errors array has no messages', async () => {
        // an empty or message-less errors array leaves nothing to list, and the
        // response body is still the most useful thing to show
        const body = JSON.stringify({ errors: [] });
        respondWith(500, body);
        expect(await getErrorMessage({ query: '{ x }' })).toBe(
            `Received 500 response: ${body}`,
        );
    });

    it('skips null entries and entries without a message', async () => {
        respondWith(
            400,
            JSON.stringify({ errors: [null, { message: 'Bad thing' }, { path: ['x'] }] }),
        );
        expect(await getErrorMessage({ query: '{ x }' })).toBe(
            'Received 400 response: Bad thing',
        );
    });

    it('keeps the response JSON and the response on the thrown error', async () => {
        const responseJSON = { errors: [{ message: 'Bad thing' }] };
        respondWith(400, JSON.stringify(responseJSON));
        type PostError = Error & { response: IncomingMessage; responseJSON: unknown };
        let error = null as null | PostError;
        try {
            await post(localURL, { query: '{ x }' });
        } catch (caught) {
            error = caught as PostError;
        }
        expect(error).not.toBeNull();
        expect(error?.responseJSON).toEqual(responseJSON);
        expect(error?.response.statusCode).toBe(400);
    });

    it('uses the response text for a non-JSON error body', async () => {
        respondWith(502, 'Bad Gateway');
        expect(await getErrorMessage({ body: 'x' })).toBe(
            'Received 502 response: Bad Gateway',
        );
    });
});
