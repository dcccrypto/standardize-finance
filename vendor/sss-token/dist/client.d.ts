import type { AuditEntry, AuditQuery, BlacklistEntry, BlacklistRequest, BurnEvent, BurnRequest, EventsResponse, HealthData, MintEvent, MintRequest, ApiKeyEntry, ApiKeyListEntry, SupplyResponse, WebhookEntry, WebhookRequest } from "./api-types";
/**
 * REST API client for the SSS backend.
 *
 * @example
 * ```ts
 * const client = new SSSClient("http://localhost:8080", "sss_mykey...");
 * const health = await client.health();
 * ```
 */
export declare class SSSClient {
    private readonly baseUrl;
    private readonly apiKey;
    constructor(baseUrl: string, apiKey: string);
    private request;
    health(): Promise<HealthData>;
    mint(req: MintRequest): Promise<MintEvent>;
    burn(req: BurnRequest): Promise<BurnEvent>;
    getSupply(tokenMint?: string): Promise<SupplyResponse>;
    getEvents(tokenMint?: string, limit?: number): Promise<EventsResponse>;
    getBlacklist(): Promise<BlacklistEntry[]>;
    addToBlacklist(req: BlacklistRequest): Promise<BlacklistEntry>;
    removeFromBlacklist(id: string): Promise<{
        removed: boolean;
        id: string;
    }>;
    /**
     * Retrieve compliance audit log entries.
     *
     * All parameters are optional. When omitted the backend returns the 100
     * most recent entries (max 1 000).
     *
     * @param query.address  Exact-match filter on the recorded wallet/contract address.
     * @param query.action   Filter by action type, e.g. `"BLACKLIST_ADD"`, `"BLACKLIST_REMOVE"`.
     * @param query.limit    Maximum number of entries (1–1000). Defaults to 100.
     *
     * @example
     * // All recent entries
     * const all = await client.getAuditLog();
     *
     * // Only entries for a specific address
     * const forAddr = await client.getAuditLog({ address: "So1111..." });
     *
     * // Latest 10 BLACKLIST_ADD actions
     * const adds = await client.getAuditLog({ action: "BLACKLIST_ADD", limit: 10 });
     */
    getAuditLog(query?: AuditQuery): Promise<AuditEntry[]>;
    getWebhooks(): Promise<WebhookEntry[]>;
    addWebhook(req: WebhookRequest): Promise<WebhookEntry>;
    deleteWebhook(id: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
    listApiKeys(): Promise<ApiKeyListEntry[]>;
    /**
     * Create a new API key.
     *
     * @warning **Admin key required.** This endpoint requires an API key with
     * admin-level privileges (`X-Api-Key` must be an admin key, not a standard
     * read/write key). Calling this with a non-admin key will result in a 403
     * Forbidden error. Treat admin keys as highly sensitive credentials and
     * never expose them in client-side code.
     *
     * @param label - Optional human-readable label for the new key.
     */
    createApiKey(label?: string): Promise<ApiKeyEntry>;
    /**
     * Delete an API key by ID.
     *
     * @warning **Admin key required.** This endpoint requires an API key with
     * admin-level privileges (`X-Api-Key` must be an admin key). Calling this
     * with a non-admin key will result in a 403 Forbidden error.
     *
     * @param id - The ID of the API key to delete.
     */
    deleteApiKey(id: string): Promise<{
        deleted: boolean;
    }>;
}
//# sourceMappingURL=client.d.ts.map