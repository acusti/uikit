import type { Segment } from '../src/Highlighted.js';
import type { InlineNode, KeyItem } from '../src/usage/PackageUsage.js';

export type ParsedReadmeUsage = {
    readonly apiURL: string;
    readonly blocks: ReadonlyArray<ParsedUsageBlock>;
    readonly keyItems: ReadonlyArray<KeyItem>;
    readonly keyTitle: string;
};

export type ParsedUsageBlock =
    | {
          readonly code: string;
          readonly kind: 'code';
          readonly language: string;
          readonly segments: ReadonlyArray<Segment>;
      }
    | {
          readonly content: ReadonlyArray<InlineNode>;
          readonly kind: 'paragraph';
      };

export function parseReadmeUsage(
    markdown: string,
    readmeBaseURL: string,
): ParsedReadmeUsage;
