// a package page’s Playgrounds, one per component its package registers
import LivePlayground from '../live/LivePlayground.js';
import { getEntriesForPackage } from './entries.js';

type Props = { packageName: string };

export default function PackagePlaygrounds({ packageName }: Props) {
    return getEntriesForPackage(packageName).map((entry) => (
        <LivePlayground entry={entry} key={entry.type} />
    ));
}
