import { sortByBestMatch } from '@acusti/matchmaking';

type Props = { items: Array<string>; query: string };

export default function SearchResults({ items, query }: Props) {
    const results = sortByBestMatch({ excludeMismatches: true, items, text: query });
    return (
        <ul>
            {results.map((item) => (
                <li key={item}>{item}</li>
            ))}
        </ul>
    );
}
