import { Style } from '@acusti/sheets';
import { type CSSProperties, Fragment } from 'react';

import codeSheet from '../code.css?sheet';
import Highlighted, { type Segment } from '../Highlighted.js';
import usageSheet from './usage.css?sheet';

export type InlineNode =
    | { readonly kind: 'code'; readonly text: string }
    | { readonly kind: 'em'; readonly text: string }
    | {
          readonly href: string;
          readonly isCode?: boolean;
          readonly kind: 'link';
          readonly text: string;
      }
    | { readonly kind: 'strong'; readonly text: string }
    | { readonly kind: 'text'; readonly text: string };

export type KeyItem = {
    readonly description: ReadonlyArray<InlineNode>;
    readonly meta?: string;
    readonly name: string;
};

export type PackageUsageData = {
    readonly apiURL: string;
    readonly blocks: ReadonlyArray<UsageBlock>;
    readonly keyItems: ReadonlyArray<KeyItem>;
    readonly keyTitle: string;
};

export type UsageBlock =
    | {
          readonly kind: 'code';
          readonly language: string;
          readonly segments: ReadonlyArray<Segment>;
      }
    | {
          readonly content: ReadonlyArray<InlineNode>;
          readonly kind: 'paragraph';
      };

type Props = { usage: PackageUsageData };

export default function PackageUsageView({ usage }: Props) {
    const maxNameChars = Math.max(0, ...usage.keyItems.map((item) => item.name.length));
    const codeBlocks = usage.blocks.filter((block) => block.kind === 'code');

    return (
        <>
            <Style sheet={codeSheet} />
            <Style sheet={usageSheet} />
            <div className="usage-body">
                {usage.blocks.map((block, index) => {
                    if (block.kind === 'paragraph') {
                        return (
                            // blocks are static build-time output
                            // oxlint-disable-next-line react/no-array-index-key
                            <p className="usage-prose" key={index}>
                                {renderInline(block.content)}
                            </p>
                        );
                    }
                    const codeNumber = codeBlocks.indexOf(block) + 1;
                    return (
                        <Highlighted
                            aria-label={
                                codeBlocks.length === 1
                                    ? 'Usage example'
                                    : `Usage example ${codeNumber}`
                            }
                            className="usage-code"
                            // oxlint-disable-next-line react/no-array-index-key
                            key={index}
                            segments={block.segments}
                        />
                    );
                })}
                <div
                    className="usage-keys"
                    style={
                        {
                            '--key-name-width': `${maxNameChars + 3}ch`,
                        } as CSSProperties
                    }
                >
                    <h3 className="usage-keys-title">{usage.keyTitle}</h3>
                    {usage.keyItems.map((item) => (
                        <details className="usage-key-item" key={item.name}>
                            <summary className="usage-key-summary">
                                <code className="usage-key-name">{item.name}</code>
                                {item.meta == null ? (
                                    <span />
                                ) : (
                                    <span className="usage-key-meta">{item.meta}</span>
                                )}
                                <span aria-hidden className="usage-key-toggle" />
                            </summary>
                            <p className="usage-key-description">
                                {renderInline(item.description)}
                            </p>
                        </details>
                    ))}
                </div>
                <a className="usage-api-link" href={usage.apiURL}>
                    <span>Full API in README</span>
                    <svg aria-hidden className="usage-api-arrow" viewBox="0 0 16 16">
                        <path d="M3 13 13 3M5 3h8v8" />
                    </svg>
                </a>
            </div>
        </>
    );
}

function renderInline(nodes: ReadonlyArray<InlineNode>) {
    return nodes.map((node, index) => {
        if (node.kind === 'text') {
            // inline runs never reorder
            // oxlint-disable-next-line react/no-array-index-key
            return <Fragment key={index}>{node.text}</Fragment>;
        }
        if (node.kind === 'code') {
            // oxlint-disable-next-line react/no-array-index-key
            return <code key={index}>{node.text}</code>;
        }
        if (node.kind === 'em') {
            // oxlint-disable-next-line react/no-array-index-key
            return <em key={index}>{node.text}</em>;
        }
        if (node.kind === 'strong') {
            // oxlint-disable-next-line react/no-array-index-key
            return <strong key={index}>{node.text}</strong>;
        }
        return (
            // oxlint-disable-next-line react/no-array-index-key
            <a href={node.href} key={index}>
                {node.isCode === true ? <code>{node.text}</code> : node.text}
            </a>
        );
    });
}
