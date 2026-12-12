import type { Segment } from '../src/Highlighted.js';
import type {
    InlineNode,
    PackageUsageData,
    UsageBlock,
} from '../src/usage/PackageUsage.js';

export type InlineParseContext = {
    readonly anchors: Set<string>;
    readonly brokenAnchors: Array<string>;
    readonly readmeBaseURL: string;
    readonly refs: Map<string, string>;
};

export type ParsedReadmeUsage = Omit<PackageUsageData, 'blocks'> & {
    readonly blocks: ReadonlyArray<ParsedUsageBlock>;
};

export type ParsedUsageBlock =
    | (Extract<UsageBlock, { kind: 'code' }> & { readonly code: string })
    | Extract<UsageBlock, { kind: 'paragraph' }>;

export function highlightSnippet(code: string, language: string): Array<Segment>;

export function parseInline(
    input: string,
    context: InlineParseContext,
): Array<InlineNode>;

export function parseReadmeUsage(
    markdown: string,
    readmeBaseURL: string,
): ParsedReadmeUsage;

export function slugifyHeading(heading: string): string;
