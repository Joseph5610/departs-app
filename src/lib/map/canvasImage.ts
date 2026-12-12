/**
 * The canvas's pixels, or null when the browser cannot read them: Safari throws `InvalidStateError` once it has
 * dropped a canvas's backing store under memory pressure.
 */
export const readCanvas = (ctx: CanvasRenderingContext2D): ImageData | null => {
    const { canvas } = ctx;
    if (canvas.width === 0 || canvas.height === 0) return null;
    try {
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch {
        return null;
    }
};

/** Reads a throwaway canvas, then frees its backing store at once, as Safari counts canvas memory until garbage collection. */
export const readAndReleaseCanvas = (ctx: CanvasRenderingContext2D): ImageData | null => {
    const image = readCanvas(ctx);
    ctx.canvas.width = 0;
    ctx.canvas.height = 0;
    return image;
};
