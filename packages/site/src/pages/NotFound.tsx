import { Style } from '@acusti/styling';

import posterSheet from './poster.css?sheet';

export default function NotFound() {
    return (
        <>
            <Style sheet={posterSheet} />
            <section aria-labelledby="not-found-title" className="poster surface-ink">
                <h1 className="poster-title" id="not-found-title">
                    404
                </h1>
                <p className="poster-lede">
                    No page at this address. The packages are listed on the{' '}
                    <a href="/">home page</a>.
                </p>
            </section>
        </>
    );
}
