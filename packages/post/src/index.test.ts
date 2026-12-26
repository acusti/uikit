import http, { type IncomingHttpHeaders, type IncomingMessage } from 'node:http';
import https, { type RequestOptions } from 'node:https';
import { duplexPair } from 'node:stream';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { post } from './index.js';

type ReceivedRequest = {
    body: string;
    headers: IncomingHttpHeaders;
    method: string | undefined;
    url: string | undefined;
};

const GRAPHQL_URL = 'https://api.example.com/graphql';

const expectGraphQLRequest = (
    requests: Array<ReceivedRequest>,
    expectedQuery: string,
) => {
    expect(requests).toHaveLength(1);
    const expectedBody = JSON.stringify({ query: expectedQuery });
    expect(requests[0]).toEqual({
        body: expectedBody,
        headers: expect.objectContaining({
            'content-length': String(Buffer.byteLength(expectedBody)),
            'content-type': 'application/json; charset=UTF-8',
            host: new URL(GRAPHQL_URL).host,
        }),
        method: 'POST',
        url: '/graphql',
    });
};

// routes post’s https.request to an in-memory server that answers each
// request with handleRequest, and returns the requests it received
const mockServer = (
    handleRequest: (body: string, response: http.ServerResponse) => void,
) => {
    const requests: Array<ReceivedRequest> = [];
    const server = http.createServer((request, response) => {
        const chunks: Array<Buffer> = [];
        request.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
        });
        request.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8');
            requests.push({
                body,
                headers: request.headers,
                method: request.method,
                url: request.url,
            });
            handleRequest(body, response);
        });
    });

    vi.spyOn(https, 'request').mockImplementation(((
        url: string | URL,
        options: RequestOptions,
        callback?: (response: IncomingMessage) => void,
    ) => {
        const target = typeof url === 'string' ? new URL(url) : url;
        return http.request(
            {
                ...options,
                // Connect http.request to http.createServer in memory rather than
                // binding 127.0.0.1, since sandboxed environments block connect(2)
                // with EPERM. Requests and responses still cross Node’s real HTTP
                // parser and serializer, producing real Buffer chunks and real
                // content-length framing.
                createConnection: () => {
                    const [clientSocket, serverSocket] = duplexPair();
                    server.emit('connection', serverSocket);
                    return clientSocket;
                },
                // createConnection bypasses the agent, leaving ClientRequest with
                // no default port so it would append :80 to Host without this
                defaultPort: 80,
                hostname: target.hostname,
                path: `${target.pathname}${target.search}`,
            },
            callback,
        );
    }) as typeof https.request);

    return requests;
};

const mockGraphQLServer = (responsePayload: unknown) =>
    mockServer((_body, response) => {
        response.writeHead(200, {
            'content-type': 'application/json; charset=UTF-8',
        });
        response.end(JSON.stringify(responsePayload));
    });

const respondWith = (statusCode: number, body: string) =>
    mockServer((_body, response) => {
        response.writeHead(statusCode, { 'content-type': 'application/json' });
        response.end(body);
    });

const getErrorMessage = async (options: Parameters<typeof post>[1]) => {
    try {
        await post(GRAPHQL_URL, options);
    } catch (error) {
        return (error as Error).message;
    }
    throw new Error('expected post to throw');
};

describe('post', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('performs a POST request to a GraphQL API for a List query and returns the response as JSON', async () => {
        const requests = mockGraphQLServer({
            data: {
                countries: [
                    { capital: 'Andorra la Vella', emoji: '🇦🇩', name: 'Andorra' },
                    { capital: 'Mexico City', emoji: '🇲🇽', name: 'Mexico' },
                ],
            },
        });

        const result = await post<{
            data?: {
                countries: Array<{ capital: string; emoji: string; name: string }>;
            };
            errors?: Array<{ message: string }>;
        }>(GRAPHQL_URL, {
            query: `query {
              countries {
                name
                capital
                emoji
              }
            }`,
        });

        expectGraphQLRequest(requests, 'query { countries { name capital emoji } }');

        const first = result.data!.countries[0];
        expect(first.name).toBe('Andorra');
        expect(first.capital).toBe('Andorra la Vella');
        expect(first.emoji).toBe('🇦🇩');
    });

    it('performs a POST request to a GraphQL API for a Get query and returns the response as JSON', async () => {
        const requests = mockGraphQLServer({
            data: {
                country: {
                    languages: [{ code: 'es', name: 'Spanish' }],
                    name: 'Mexico',
                    native: 'México',
                },
            },
        });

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
        }>(GRAPHQL_URL, {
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

        expectGraphQLRequest(
            requests,
            'query { country(code: "MX") { name native languages { code name } } }',
        );

        const country = result.data!.country;
        expect(country.name).toBe('Mexico');
        expect(country.native).toBe('México');
        expect(country.languages[0].code).toBe('es');
    });

    it('sends a body with multi-byte characters whole', async () => {
        const requests = mockServer((body, response) => {
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(body);
        });
        const variables = { name: 'México 🇲🇽 Ελλάδα' };
        const result = await post<{ variables: typeof variables }>(GRAPHQL_URL, {
            query: 'query Country($name: String) { country(name: $name) { code } }',
            variables,
        });
        expect(result.variables).toEqual(variables);
        expect(JSON.parse(requests[0].body)).toEqual(result);
        expect(requests[0].headers['content-length']).toBe(
            String(Buffer.byteLength(requests[0].body)),
        );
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
            await post(GRAPHQL_URL, { query: '{ x }' });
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
