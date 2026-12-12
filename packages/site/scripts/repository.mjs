// Shared by the site and its build scripts so the GitHub package base URL
// lives in one place without pulling build-time parsers into client bundles.
const PACKAGE_REPOSITORY_BASE_URL = 'https://github.com/acusti/uikit/tree/main/packages';

/**
 * GitHub directory URL for a workspace package by its slug.
 * @param {string} slug
 */
export function getPackageRepositoryURL(slug) {
    return `${PACKAGE_REPOSITORY_BASE_URL}/${slug}`;
}
