// The layout of an Interface scenario, in the frame every bespoke demo has:
// the scenario on a stage, and beside it a panel of what changes it and what
// it reports. It carries .kit-theme, so the kit’s components inside it are
// themed as the Playground’s are.
import { Style } from '@acusti/styling';
import { type ReactNode, useId } from 'react';

import kitThemeSheet from '../../playground/kit-theme.css?sheet';
import DemoFrame from '../DemoFrame.js';
import scenarioSheet from './scenario.css?sheet';

type Props = {
    children: ReactNode;
    /** the element id, so other pages can link to the scenario */
    id: string;
    /** what to try, in a sentence or two */
    lede: ReactNode;
    /** the controls and readouts beside the scenario */
    panel: ReactNode;
    title: string;
};

export default function Scenario({ children, id, lede, panel, title }: Props) {
    return (
        <DemoFrame id={id} lede={lede} title={title}>
            <Style sheet={kitThemeSheet} />
            <Style sheet={scenarioSheet} />
            <div className="scenario kit-theme">
                <div className="scenario-stage">{children}</div>
                <div className="scenario-panel">{panel}</div>
            </div>
        </DemoFrame>
    );
}

/** a labelled block in a scenario’s panel */
export function PanelSection({
    children,
    title,
}: {
    children: ReactNode;
    title: string;
}) {
    return (
        <div className="scenario-panel-section">
            <h4 className="playground-label">{title}</h4>
            {children}
        </div>
    );
}

/** a cell of code under a scenario’s stage, paper on ink */
export function ScenarioCode({ children, label }: { children: string; label: string }) {
    const id = useId();
    return (
        <div className="scenario-code-cell">
            <h4 className="playground-label" id={id}>
                {label}
            </h4>
            <pre
                aria-labelledby={id}
                className="scenario-code surface-ink"
                // focusable so a keyboard can scroll it
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                tabIndex={0}
            >
                <code>{children}</code>
            </pre>
        </div>
    );
}
