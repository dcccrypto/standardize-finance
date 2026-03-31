"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SSSClient = void 0;
const error_1 = require("./error");
/**
 * REST API client for the SSS backend.
 *
 * @example
 * ```ts
 * const client = new SSSClient("http://localhost:8080", "sss_mykey...");
 * const health = await client.health();
 * ```
 */
class SSSClient {
    constructor(baseUrl, apiKey) {
        this.baseUrl = baseUrl.replace(/\/$/, "");
        this.apiKey = apiKey;
    }
    async request(method, path, body) {
        const url = `${this.baseUrl}${path}`;
        const headers = {
            "X-Api-Key": this.apiKey,
            "Content-Type": "application/json",
        };
        const res = await fetch(url, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        let envelope;
        try {
            envelope = (await res.json());
        }
        catch {
            throw new error_1.SSSError(`Unexpected non-JSON response (HTTP ${res.status})`, res.status);
        }
        if (!res.ok || !envelope.success) {
            throw new error_1.SSSError(envelope.error ?? `Request failed with status ${res.status}`, res.status);
        }
        return envelope.data;
    }
    // ─── Health ──────────────────────────────────────────────────────────────
    async health() {
        const url = `${this.baseUrl}/api/health`;
        const res = await fetch(url);
        const envelope = (await res.json());
        if (!envelope.success || !envelope.data) {
            throw new error_1.SSSError(envelope.error ?? "Health check failed", res.status);
        }
        return envelope.data;
    }
    // ─── Mint ────────────────────────────────────────────────────────────────
    async mint(req) {
        if (req.amount <= 0) {
            throw new error_1.SSSError(`mint amount must be > 0, got ${req.amount}`, 400);
        }
        return this.request("POST", "/api/mint", req);
    }
    // ─── Burn ────────────────────────────────────────────────────────────────
    async burn(req) {
        if (req.amount <= 0) {
            throw new error_1.SSSError(`burn amount must be > 0, got ${req.amount}`, 400);
        }
        return this.request("POST", "/api/burn", req);
    }
    // ─── Supply ──────────────────────────────────────────────────────────────
    async getSupply(tokenMint) {
        const qs = tokenMint
            ? `?token_mint=${encodeURIComponent(tokenMint)}`
            : "";
        return this.request("GET", `/api/supply${qs}`);
    }
    // ─── Events ──────────────────────────────────────────────────────────────
    async getEvents(tokenMint, limit) {
        const params = new URLSearchParams();
        if (tokenMint)
            params.set("token_mint", tokenMint);
        if (limit !== undefined)
            params.set("limit", String(limit));
        const qs = params.toString() ? `?${params.toString()}` : "";
        return this.request("GET", `/api/events${qs}`);
    }
    // ─── Compliance: blacklist ────────────────────────────────────────────────
    async getBlacklist() {
        return this.request("GET", "/api/compliance/blacklist");
    }
    async addToBlacklist(req) {
        return this.request("POST", "/api/compliance/blacklist", req);
    }
    async removeFromBlacklist(id) {
        return this.request("DELETE", `/api/compliance/blacklist/${encodeURIComponent(id)}`);
    }
    // ─── Compliance: audit log ────────────────────────────────────────────────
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
    async getAuditLog(query = {}) {
        const params = new URLSearchParams();
        if (query.address)
            params.set("address", query.address);
        if (query.action)
            params.set("action", query.action);
        if (query.limit !== undefined)
            params.set("limit", String(query.limit));
        const qs = params.toString() ? `?${params.toString()}` : "";
        return this.request("GET", `/api/compliance/audit${qs}`);
    }
    // ─── Webhooks ────────────────────────────────────────────────────────────
    async getWebhooks() {
        return this.request("GET", "/api/webhooks");
    }
    async addWebhook(req) {
        return this.request("POST", "/api/webhooks", req);
    }
    async deleteWebhook(id) {
        return this.request("DELETE", `/api/webhooks/${encodeURIComponent(id)}`);
    }
    // ─── API key management ───────────────────────────────────────────────────
    async listApiKeys() {
        const data = await this.request("GET", "/api/admin/keys");
        return data.api_keys;
    }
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
    async createApiKey(label) {
        return this.request("POST", "/api/admin/keys", {
            label: label ?? "unnamed",
        });
    }
    /**
     * Delete an API key by ID.
     *
     * @warning **Admin key required.** This endpoint requires an API key with
     * admin-level privileges (`X-Api-Key` must be an admin key). Calling this
     * with a non-admin key will result in a 403 Forbidden error.
     *
     * @param id - The ID of the API key to delete.
     */
    async deleteApiKey(id) {
        return this.request("DELETE", `/api/admin/keys/${encodeURIComponent(id)}`);
    }
}
exports.SSSClient = SSSClient;
//# sourceMappingURL=client.js.map