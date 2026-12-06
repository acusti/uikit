import { groups } from './catalog.js';
import { IS_STAGE_ENABLED, type Route, STAGE_PATH } from './router.js';
import Shape from './shapes/Shape.js';
import Wordmark from './wordmark.svg?react';

type Props = { route: Route };

/** the fixed rail of shapes: one per group, plus the Stage when it’s enabled */
export default function Rail({ route }: Props) {
    const currentGroup = route.kind === 'package' ? route.package.group : null;

    return (
        <nav aria-label="Site" className="rail">
            <a
                aria-current={route.kind === 'home' ? 'page' : undefined}
                className="rail-home"
                href="/"
            >
                <Wordmark aria-hidden className="wordmark" focusable="false" />
                <span className="visually-hidden">uikit</span>
            </a>
            <ul className="rail-groups">
                {groups.map((group) => (
                    <li data-colour={group.colour} key={group.id}>
                        <a
                            aria-current={group.id === currentGroup ? 'true' : undefined}
                            className="rail-link"
                            href={`/#${group.id}`}
                        >
                            <Shape className="rail-shape" shape={group.shape} />
                            <span className="rail-label">{group.name}</span>
                        </a>
                    </li>
                ))}
            </ul>
            {IS_STAGE_ENABLED ? (
                <a
                    aria-current={route.kind === 'stage' ? 'page' : undefined}
                    className="rail-link rail-stage"
                    href={STAGE_PATH}
                >
                    <span aria-hidden className="rail-stage-glyph">
                        <Shape hasKeyline shape="square" />
                        <Shape hasKeyline shape="circle" />
                        <Shape hasKeyline shape="triangle" />
                    </span>
                    <span className="rail-label">Stage</span>
                </a>
            ) : null}
        </nav>
    );
}
