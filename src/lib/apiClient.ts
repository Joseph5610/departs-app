import { AppErrorCode, createAppError, parseFetchError } from '@/types';
import { API_BASE_URL, QUERY_TIMING_MS } from '@/config/data';

/**
 * Enhanced fetch wrapper with timeout and automatic error normalization.
 */
export async function apiFetch<T>(
    url: string | URL,
    options: RequestInit & { timeout?: number } = {}
): Promise<T> {
    const { timeout = QUERY_TIMING_MS.API_REQUEST_TIMEOUT, signal, ...fetchOptions } = options;

    let finalUrl = url.toString();
    if (finalUrl.startsWith('/')) {
        finalUrl = `${API_BASE_URL}${finalUrl}`;
    } else if (finalUrl.startsWith(window.location.origin)) {
        const path = finalUrl.slice(window.location.origin.length);
        if (path.startsWith('/')) {
             finalUrl = `${window.location.origin}${API_BASE_URL}${path}`;
        }
    }

    // Linked by hand: AbortSignal.any needs iOS 17.4+.
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    const abortFromCaller = () => controller.abort(signal?.reason);
    if (signal?.aborted) abortFromCaller();
    else signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
        const response = await fetch(finalUrl, {
            ...fetchOptions,
            signal: controller.signal
        });

        if (!response.ok) {
            throw await parseFetchError(response);
        }

        return await response.json();
    } catch (error: unknown) {
        if (signal?.aborted) throw error;

        if (error instanceof Error && error.name === 'AbortError') {
            throw createAppError('Request timed out', { code: AppErrorCode.TIMEOUT });
        }

        if (error instanceof TypeError) {
            throw createAppError('Network error or server unreachable', { code: AppErrorCode.NETWORK_ERROR, isUpstream: false });
        }

        throw error;
    } finally {
        clearTimeout(id);
        signal?.removeEventListener('abort', abortFromCaller);
    }
}
