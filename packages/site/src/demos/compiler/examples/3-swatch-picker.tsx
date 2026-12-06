import { useState } from 'react';

type Props = { inks: Array<string>; onPick: (ink: string) => void };

export default function SwatchPicker({ inks, onPick }: Props) {
    const [picked, setPicked] = useState(inks[0]);
    const handlePick = (ink: string) => {
        setPicked(ink);
        onPick(ink);
    };
    return (
        <div role="group">
            {inks.map((ink) => (
                <button
                    aria-pressed={ink === picked}
                    key={ink}
                    onClick={() => handlePick(ink)}
                    type="button"
                >
                    {ink}
                </button>
            ))}
        </div>
    );
}
