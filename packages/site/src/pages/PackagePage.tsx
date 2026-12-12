import { Style } from '@acusti/sheets';
import { type CSSProperties, Fragment } from 'react';

import { getPackageRepositoryURL } from '../../scripts/repository.mjs';
import {
    getBuiltOn,
    getBundleBadgeImageURL,
    getBundleBadgePageURL,
    getGroup,
    getOutsideDependencies,
    getPackagesInGroup,
    getPeerDependencies,
    getUsedBy,
    type Package,
} from '../catalog.js';
import { getDemosForPackage } from '../demos/index.js';
import { PackagePlaygrounds, PLAYGROUND_PACKAGES } from '../playground/packages.js';
import { getPackagePath, getStorybookDocsPath } from '../router.js';
import Shape from '../shapes/Shape.js';
import { usageBySlug } from '../usage/index.js';
import packageSheet from './package.css?sheet';

type Props = { item: Package };

export default function PackagePage({ item }: Props) {
    const group = getGroup(item.group);
    const builtOn = getBuiltOn(item);
    const outside = getOutsideDependencies(item);
    const peers = getPeerDependencies(item);
    const usedBy = getUsedBy(item);
    const siblings = getPackagesInGroup(item.group).filter((other) => other !== item);
    const repositoryURL = `${getPackageRepositoryURL(item.slug)}#readme`;
    const npmURL = `https://www.npmjs.com/package/${item.name}`;
    const hasPlaygrounds = PLAYGROUND_PACKAGES.has(item.name);
    const demos = getDemosForPackage(item.name);
    const Usage = usageBySlug[item.slug];

    return (
        <>
            <Style sheet={packageSheet} />
            <header
                className="package-header"
                data-colour={group.colour}
                style={{ '--chars': item.slug.length } as CSSProperties}
            >
                <div className="package-title-block">
                    <a className="package-group" href={`/#${group.id}`}>
                        <Shape
                            className="package-group-shape"
                            isOutlined={item.status === 'maintenance'}
                            shape={group.shape}
                        />
                        <span className="package-group-name">{group.name}</span>
                    </a>
                    <p className="package-scope">@acusti/</p>
                    <h1 className="package-title">{item.slug}</h1>
                    {item.status === 'maintenance' ? (
                        <p className="package-status">Maintenance</p>
                    ) : null}
                    <p className="package-pitch">{item.pitch}</p>
                    {item.hasBundleSize ? (
                        <a
                            className="package-badge-link"
                            href={getBundleBadgePageURL(item)}
                        >
                            <img
                                alt={`Minified and gzipped bundle size for ${item.name}`}
                                className="package-badge"
                                height={24}
                                src={getBundleBadgeImageURL(item)}
                            />
                        </a>
                    ) : null}
                </div>
                <div aria-hidden className="package-composition">
                    <Shape
                        className="package-composition-shape"
                        isOutlined={item.status === 'maintenance'}
                        shape={group.shape}
                    />
                </div>
            </header>
            <section aria-label="Install" className="package-install">
                <code className="package-command">npm install {item.name}</code>
                <a className="package-install-link" href="#usage">
                    Usage
                </a>
                <a className="package-install-link" href={repositoryURL}>
                    README
                </a>
                <a className="package-install-link" href={npmURL}>
                    npm
                </a>
            </section>
            <section aria-labelledby="demos-title" className="package-demos">
                <h2 className="package-section-title" id="demos-title">
                    Demos
                </h2>
                {demos.length > 0 || hasPlaygrounds ? (
                    <div className="package-playgrounds">
                        {demos.map(({ Component, id }) => (
                            <Component key={id} />
                        ))}
                        {hasPlaygrounds ? (
                            <PackagePlaygrounds packageName={item.name} />
                        ) : null}
                    </div>
                ) : (
                    <p className="package-demos-note">
                        Demos you can change, then read the code for, are on their way.{' '}
                        {item.storybook == null ? (
                            <>
                                Until then, <a href={repositoryURL}>its README</a> covers
                                what it does.
                            </>
                        ) : (
                            <>
                                Until then, {item.slug}’s stories are in{' '}
                                <a href={getStorybookDocsPath(item.storybook)}>
                                    Storybook
                                </a>
                                .
                            </>
                        )}
                    </p>
                )}
            </section>
            {Usage == null ? null : (
                <section
                    aria-labelledby="usage-title"
                    className="package-usage"
                    id="usage"
                >
                    <h2 className="package-section-title" id="usage-title">
                        Usage
                    </h2>
                    <Usage />
                </section>
            )}
            <section aria-labelledby="works-with-title" className="package-works-with">
                <h2 className="package-section-title" id="works-with-title">
                    Works with
                </h2>
                <div className="package-relations">
                    <div className="package-relation">
                        <h3 className="package-relation-title">Dependencies</h3>
                        {builtOn.length > 0 ? <PackageList items={builtOn} /> : null}
                        {outside.length > 0 ? (
                            <ul className="package-list">
                                {outside.map((name) => (
                                    <li key={name}>
                                        <a
                                            className="package-list-link"
                                            href={`https://www.npmjs.com/package/${name}`}
                                        >
                                            <svg
                                                aria-hidden
                                                className="package-list-external"
                                                viewBox="0 0 16 16"
                                            >
                                                <path d="M3 13 13 3M5 3h8v8" />
                                            </svg>
                                            <span>{name}</span>
                                            <span className="visually-hidden">
                                                , on npm
                                            </span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                        {builtOn.length === 0 && outside.length === 0 ? (
                            <p className="package-relation-empty">None.</p>
                        ) : null}
                        {peers.length > 0 ? (
                            <p className="package-relation-note">
                                Peer dependencies:{' '}
                                {peers.map((name, index) => (
                                    <Fragment key={name}>
                                        {index > 0 ? ', ' : null}
                                        <span className="package-relation-peer">
                                            {name}
                                        </span>
                                    </Fragment>
                                ))}
                            </p>
                        ) : null}
                    </div>
                    <div className="package-relation">
                        <h3 className="package-relation-title">Used by</h3>
                        {usedBy.length > 0 ? (
                            <PackageList items={usedBy} />
                        ) : (
                            <p className="package-relation-empty">
                                No other uikit package.
                            </p>
                        )}
                    </div>
                    <div className="package-relation">
                        <h3 className="package-relation-title">Also in {group.name}</h3>
                        <PackageList items={siblings} />
                    </div>
                </div>
            </section>
        </>
    );
}

function PackageList({ items }: { items: ReadonlyArray<Package> }) {
    return (
        <ul className="package-list">
            {items.map((other) => {
                const group = getGroup(other.group);
                return (
                    <li data-colour={group.colour} key={other.slug}>
                        <a className="package-list-link" href={getPackagePath(other)}>
                            <Shape
                                className="package-list-shape"
                                hasKeyline
                                isOutlined={other.status === 'maintenance'}
                                shape={group.shape}
                            />
                            <span>{other.slug}</span>
                            <span className="visually-hidden">, {group.name}</span>
                        </a>
                    </li>
                );
            })}
        </ul>
    );
}
