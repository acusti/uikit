import InputText from '@acusti/input-text';
import { Style } from '@acusti/styling';
import { capitalize, getInitials, getNameFromEmail } from '@acusti/textual';
import { useId, useState } from 'react';

import DemoFrame from '../DemoFrame.js';
import dataSheet from './data.css?sheet';
import Outputs from './Outputs.js';

export default function TextualTryIt() {
    const id = useId();
    const [name, setName] = useState('franklin delano roosevelt');
    const [email, setEmail] = useState('marianne.brandt+metal@example.com');
    return (
        <DemoFrame lede="Type a name and an email address." title="Try it">
            <Style sheet={dataSheet} />
            <div className="demo-cells">
                <div className="demo-cell">
                    <div className="demo-field">
                        <label className="demo-field-label" htmlFor={`${id}-name`}>
                            A name or title
                        </label>
                        <InputText
                            id={`${id}-name`}
                            initialValue={name}
                            maxLength={200}
                            onChangeValue={setName}
                        />
                    </div>
                    <Outputs
                        label="What the name gives"
                        rows={[
                            ['capitalize(text)', capitalize(name)],
                            ['getInitials(text)', getInitials(name)],
                            ['getInitials(text, 2)', getInitials(name, 2)],
                        ]}
                    />
                </div>
                <div className="demo-cell">
                    <div className="demo-field">
                        <label className="demo-field-label" htmlFor={`${id}-email`}>
                            An email address
                        </label>
                        <InputText
                            id={`${id}-email`}
                            initialValue={email}
                            maxLength={200}
                            onChangeValue={setEmail}
                            type="email"
                        />
                    </div>
                    <Outputs
                        label="What the email address gives"
                        rows={[['getNameFromEmail(email)', getNameFromEmail(email)]]}
                    />
                </div>
            </div>
        </DemoFrame>
    );
}
