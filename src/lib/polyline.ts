/**
 * Reads Google's encoded polyline back into rows of `columns` numbers with `decimals`. departs-data writes it in
 * `scripts/lib/polyline.ts`.
 */
export function decodePolyline(encoded: string, columns: number, decimals: number): number[][] {
    const factor = 10 ** decimals;
    const previous = new Array<number>(columns).fill(0);
    const rows: number[][] = [];
    let at = 0;
    while (at < encoded.length) {
        const row = new Array<number>(columns);
        for (let column = 0; column < columns; column++) {
            let bits = 0;
            let shift = 0;
            let chunk: number;
            do {
                chunk = encoded.charCodeAt(at++) - 63;
                bits |= (chunk & 0x1f) << shift;
                shift += 5;
            } while (chunk >= 0x20);
            previous[column] += bits & 1 ? ~(bits >> 1) : bits >> 1;
            row[column] = previous[column] / factor;
        }
        rows.push(row);
    }
    return rows;
}
