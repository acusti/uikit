import { type AWSOptions, getHeadersWithAuthorization } from '@acusti/aws-signature-v4';
import {
    type FetchOptions,
    type FetchOptionsWithBody,
    getRequestOptionsAndBody,
    post,
} from '@acusti/post';

// Reference: https://docs.aws.amazon.com/appsync/latest/devguide/troubleshooting-and-common-mistakes.html
export type GraphQLResponseError = {
    errorType: string;
    locations: Array<{ column: number; line: number }>;
    message: string;
    path: Array<string>;
};

const ENV_KEY = 'AWS_ACCESS_KEY_ID';
const ENV_SECRET = 'AWS_SECRET_ACCESS_KEY';
const ENV_SESSION = 'AWS_SESSION_TOKEN';

const appsyncFetch = async <Result>(
    resource: string,
    fetchOptions: FetchOptions,
    awsOptions: Partial<AWSOptions> = {},
): Promise<{ data?: Result; errors?: Array<GraphQLResponseError> }> => {
    type ResponseJSON = { data?: Result; errors?: Array<GraphQLResponseError> };

    const { body, requestOptions } = getRequestOptionsAndBody(fetchOptions);
    const request = { ...requestOptions, body };

    if (awsOptions.accessKeyId == null && typeof process !== 'undefined') {
        // BEGIN https://github.com/aws/aws-sdk-js-v3/blob/main/packages/credential-provider-env/src/fromEnv.ts
        const accessKeyId: string | undefined = process.env[ENV_KEY];
        const secretAccessKey: string | undefined = process.env[ENV_SECRET];
        const sessionToken: string | undefined = process.env[ENV_SESSION];
        if (accessKeyId && secretAccessKey) {
            awsOptions = {
                ...awsOptions,
                accessKeyId,
                secretAccessKey,
                ...(sessionToken && { sessionToken }),
            };
        }
        // END https://github.com/aws/aws-sdk-js-v3/blob/main/packages/credential-provider-env/src/fromEnv.ts
    }

    const { accessKeyId, secretAccessKey } = awsOptions;
    if (!accessKeyId || !secretAccessKey) {
        throw new Error(
            `@acusti/appsync-fetch found no AWS credentials for ${resource}. Pass accessKeyId and secretAccessKey as options or set the ${ENV_KEY} and ${ENV_SECRET} environment variables.`,
        );
    }

    request.headers = await getHeadersWithAuthorization(
        resource,
        request as FetchOptionsWithBody,
        { ...awsOptions, accessKeyId, secretAccessKey },
    );

    return await post<ResponseJSON>(resource, request);
};

export { appsyncFetch, getHeadersWithAuthorization };
