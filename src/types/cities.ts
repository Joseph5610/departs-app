/**
 * Where a network has stops (departs-data `coverage.json`): stop counts per `x|y` grid cell of `cell` degrees,
 * and the network's own colour by mode, for its stop badges and the lines it gives no colour.
 */
export interface NetworkCoverage {
    cell: number;
    cells: Record<string, number>;
    mode_colors?: Record<string, string>;
}
