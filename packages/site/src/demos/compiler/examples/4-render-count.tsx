import { useRef } from 'react';

export default function RenderCount({ label }: { label: string }) {
    const renders = useRef(0);
    renders.current += 1;
    return (
        <p>
            {label}: rendered {renders.current} times
        </p>
    );
}
