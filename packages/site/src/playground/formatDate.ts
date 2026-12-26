const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/**
 * e.g. 12 Mar 2027, without Intl (so the server’s matches). A date-time
 * shows its day in the reader’s time zone; a date alone is that calendar day
 * everywhere (new Date() would read it as midnight UTC, the day before west
 * of UTC).
 */
export default function formatDate(value: string) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split('-').map(Number);
        return `${day} ${MONTHS[month - 1]} ${year}`;
    }
    const date = new Date(value);
    return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
