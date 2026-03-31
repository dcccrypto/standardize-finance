/**
 * Custom error class for SSS REST API errors.
 */
export declare class SSSError extends Error {
    readonly statusCode: number;
    constructor(message: string, statusCode: number);
}
//# sourceMappingURL=error.d.ts.map