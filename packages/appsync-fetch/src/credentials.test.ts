import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { appsyncFetch } from './index.js';

const ACCESS_KEY_ID = 'ASIA1ABCDEF2GHIJKLMO';
const SECRET_ACCESS_KEY = 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY';
const SESSION_TOKEN = 'thisisafakesessiontoken';
// a second key pair, for the environment when the options pass the first
const ENV_ACCESS_KEY_ID = 'ASIA9ZYXWVU8TSRQPONM';
const ENV_SECRET_ACCESS_KEY = 'aDifferentFakeSecretAccessKeyForTheEnv0';
const RESPONSE_AS_JSON = { data: { listItems: { items: [] } } };

// a local server stands in for AppSync and records each request it receives,
// so these tests run the real signing and sending code with no network access
describe('appsyncFetch credentials and region', () => {
    const receivedHeaders: Array<IncomingHttpHeaders> = [];
    let resource = '';
    const server = createServer((request, response) => {
        receivedHeaders.push(request.headers);
        request.resume();
        request.on('end', () => {
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(JSON.stringify(RESPONSE_AS_JSON));
        });
    });

    beforeAll(async () => {
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address() as AddressInfo;
        resource = `http://127.0.0.1:${port}/graphql`;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    beforeEach(() => {
        receivedHeaders.length = 0;
        for (const name of [
            'AWS_ACCESS_KEY_ID',
            'AWS_SECRET_ACCESS_KEY',
            'AWS_SESSION_TOKEN',
            'AWS_REGION',
            'REGION',
        ]) {
            vi.stubEnv(name, undefined);
        }
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('throws without sending when there are no credentials', async () => {
        await expect(appsyncFetch(resource, { query: '{ x }' })).rejects.toThrow(
            /AWS credentials/,
        );
        expect(receivedHeaders).toHaveLength(0);
    });

    it('throws without sending when the environment has only an access key ID', async () => {
        vi.stubEnv('AWS_ACCESS_KEY_ID', ACCESS_KEY_ID);
        await expect(appsyncFetch(resource, { query: '{ x }' })).rejects.toThrow(
            /AWS credentials/,
        );
        expect(receivedHeaders).toHaveLength(0);
    });

    it('throws without sending when the options have an access key ID and no secret', async () => {
        // the environment's credentials are read only when the options leave
        // out accessKeyId, so a whole pair there doesn't fill in the secret
        vi.stubEnv('AWS_ACCESS_KEY_ID', ENV_ACCESS_KEY_ID);
        vi.stubEnv('AWS_SECRET_ACCESS_KEY', ENV_SECRET_ACCESS_KEY);
        await expect(
            appsyncFetch(resource, { query: '{ x }' }, { accessKeyId: ACCESS_KEY_ID }),
        ).rejects.toThrow(/AWS credentials/);
        expect(receivedHeaders).toHaveLength(0);
    });

    it('throws without sending when the options have empty credentials', async () => {
        await expect(
            appsyncFetch(
                resource,
                { query: '{ x }' },
                { accessKeyId: '', secretAccessKey: '' },
            ),
        ).rejects.toThrow(/AWS credentials/);
        expect(receivedHeaders).toHaveLength(0);
    });

    it('signs with credentials and the region from the environment', async () => {
        vi.stubEnv('AWS_ACCESS_KEY_ID', ACCESS_KEY_ID);
        vi.stubEnv('AWS_SECRET_ACCESS_KEY', SECRET_ACCESS_KEY);
        vi.stubEnv('AWS_SESSION_TOKEN', SESSION_TOKEN);
        vi.stubEnv('AWS_REGION', 'eu-west-1');

        expect(await appsyncFetch(resource, { query: '{ x }' })).toEqual(
            RESPONSE_AS_JSON,
        );
        expect(receivedHeaders).toHaveLength(1);
        expect(receivedHeaders[0].authorization).toMatch(
            new RegExp(`Credential=${ACCESS_KEY_ID}/\\d{8}/eu-west-1/appsync/`),
        );
        expect(receivedHeaders[0]['x-amz-security-token']).toBe(SESSION_TOKEN);
    });

    it('signs with credentials passed as options', async () => {
        expect(
            await appsyncFetch(
                resource,
                { query: '{ x }' },
                {
                    accessKeyId: ACCESS_KEY_ID,
                    region: 'us-west-2',
                    secretAccessKey: SECRET_ACCESS_KEY,
                },
            ),
        ).toEqual(RESPONSE_AS_JSON);
        expect(receivedHeaders[0].authorization).toMatch(
            new RegExp(`Credential=${ACCESS_KEY_ID}/\\d{8}/us-west-2/appsync/`),
        );
    });

    it('signs with the credentials passed as options over those in the environment', async () => {
        vi.stubEnv('AWS_ACCESS_KEY_ID', ENV_ACCESS_KEY_ID);
        vi.stubEnv('AWS_SECRET_ACCESS_KEY', ENV_SECRET_ACCESS_KEY);
        vi.stubEnv('AWS_SESSION_TOKEN', SESSION_TOKEN);

        await appsyncFetch(
            resource,
            { query: '{ x }' },
            {
                accessKeyId: ACCESS_KEY_ID,
                region: 'us-west-2',
                secretAccessKey: SECRET_ACCESS_KEY,
            },
        );
        expect(receivedHeaders[0].authorization).toMatch(
            new RegExp(`Credential=${ACCESS_KEY_ID}/`),
        );
        expect(receivedHeaders[0]['x-amz-security-token']).toBeUndefined();
    });
});
