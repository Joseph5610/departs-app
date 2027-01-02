export class ApiError extends Error {
    constructor(message: string, public status: number = 500, options?: ErrorOptions) {
        super(message, options);
        this.name = 'ApiError';
    }
}

/** A data source is down or sent something unreadable: the app says so instead of blaming itself. */
export class UpstreamError extends ApiError {
    constructor(message: string, status: number = 502, options?: ErrorOptions) {
        super(message, status, options);
        this.name = 'UpstreamError';
    }
}
