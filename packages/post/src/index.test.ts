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

const mockGraphQLServer = (responsePayload: unknown) => {
    const requests: Array<ReceivedRequest> = [];
    const server = http.createServer((request, response) => {
        const chunks: Array<Buffer> = [];
        request.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
        });
        request.on('end', () => {
            requests.push({
                body: Buffer.concat(chunks).toString('utf8'),
                headers: request.headers,
                method: request.method,
                url: request.url,
            });
            response.writeHead(200, {
                'content-type': 'application/json; charset=UTF-8',
            });
            response.end(JSON.stringify(responsePayload));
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
});
