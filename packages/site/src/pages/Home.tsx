import { Style } from '@acusti/styling';
import { capitalize } from '@acusti/textual';

import { getPackagesInGroup, groups, packages } from '../catalog.js';
import { getPackagePath, STORYBOOK_PATH } from '../router.js';
import Shape from '../shapes/Shape.js';
import Wordmark from '../wordmark.svg?react';
import homeSheet from './home.css?sheet';

const NUMBER_WORDS = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
    'thirteen',
    'fourteen',
    'fifteen',
    'sixteen',
    'seventeen',
    'eighteen',
    'nineteen',
    'twenty',
];

const toWords = (count: number) => NUMBER_WORDS[count] ?? String(count);

export default function Home() {
    return (
        <>
            <Style sheet={homeSheet} />
            <section aria-labelledby="home-title" className="hero">
                <h1 className="hero-title" id="home-title">
                    <Wordmark aria-hidden className="wordmark" focusable="false" />
                    <span className="visually-hidden">uikit</span>
                </h1>
                <p className="hero-lede">
                    {capitalize(toWords(packages.length))} small npm packages for building
                    React apps: components and the keyboard layer under them, utilities
                    for messy text and values, and the Vite plugins that build this site.
                    Each is kept as lean as possible, with no runtime dependencies where
                    practical. They’re developed for{' '}
                    <a href="https://outlyne.com">Outlyne</a>, where every one runs in
                    production.
                </p>
                <div aria-hidden className="hero-composition">
                    <div className="hero-shapes">
                        <Shape className="hero-square" shape="square" />
                        <Shape className="hero-triangle" shape="triangle" />
                        <Shape className="hero-circle" shape="circle" />
                        <span className="hero-rule" />
                    </div>
                    <span className="hero-rotated">
                        {groups.map((group) => group.name.toLowerCase()).join(' / ')}
                    </span>
                </div>
            </section>
            <section aria-label="Packages by group" className="groups">
                {groups.map((group) => (
                    <section
                        aria-labelledby={`${group.id}-title`}
                        className="group"
                        data-colour={group.colour}
                        id={group.id}
                        key={group.id}
                    >
                        <header className="group-header">
                            <Shape className="group-shape" shape={group.shape} />
                            <h2 className="group-name" id={`${group.id}-title`}>
                                {group.name}
                            </h2>
                            <p className="group-role">{group.role}</p>
                        </header>
                        <ul className="group-packages">
                            {getPackagesInGroup(group.id).map((item) => (
                                <li className="group-package" key={item.slug}>
                                    <a
                                        className="group-package-link"
                                        href={getPackagePath(item)}
                                    >
                                        {item.slug}
                                    </a>
                                    <p className="group-package-pitch">{item.pitch}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </section>
            <footer className="home-footer">
                <p>
                    Every component’s stories and props are in{' '}
                    <a href={STORYBOOK_PATH}>Storybook</a>. Source, issues and changelogs
                    are on <a href="https://github.com/acusti/uikit">GitHub</a>.
                </p>
            </footer>
        </>
    );
}
