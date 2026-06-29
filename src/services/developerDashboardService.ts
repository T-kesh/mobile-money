import { redisClient } from "../config/redis";
import { RATE_LIMIT_CONFIG } from "../middleware/rateLimit";
import { queryRead } from "../config/database";

export interface EndpointUsage {
  endpoint: string;
  requests: number;
  limit: number;
  remaining: number;
  windowMs: number;
  resetTime: string;
}

export interface DashboardStats {
  partnerId: string;
  totalRequests: number;
  endpoints: EndpointUsage[];
  generatedAt: string;
}

const ENDPOINT_CONFIGS: Record<string, { limit: number; windowMs: number }> = {
  SEP24: { limit: RATE_LIMIT_CONFIG.SEP24_LIMIT, windowMs: RATE_LIMIT_CONFIG.SEP24_WINDOW_MS },
  SEP31: { limit: RATE_LIMIT_CONFIG.SEP31_LIMIT, windowMs: RATE_LIMIT_CONFIG.SEP31_WINDOW_MS },
  SEP12: { limit: RATE_LIMIT_CONFIG.SEP12_LIMIT, windowMs: RATE_LIMIT_CONFIG.SEP12_WINDOW_MS },
  EXPORT: { limit: RATE_LIMIT_CONFIG.EXPORT_LIMIT, windowMs: RATE_LIMIT_CONFIG.EXPORT_WINDOW_MS },
};

export class DeveloperDashboardService {
  /**
   * Get rate limit usage for all endpoints for a given partner/user
   */
  async getUsageStats(partnerId: string): Promise<DashboardStats> {
    const endpoints: EndpointUsage[] = [];
    let totalRequests = 0;

    for (const [name, config] of Object.entries(ENDPOINT_CONFIGS)) {
      const key = `ratelimit:${partnerId}:${name}`;
      const now = Date.now();
      const windowStart = Math.floor(now / config.windowMs) * config.windowMs;
      const resetTime = new Date(windowStart + config.windowMs).toISOString();

      let count = 0;
      try {
        const raw = await redisClient.get(key);
        count = raw ? parseInt(raw.toString(), 10) : 0;
      } catch {
        count = 0;
      }

      totalRequests += count;
      endpoints.push({
        endpoint: name,
        requests: count,
        limit: config.limit,
        remaining: Math.max(0, config.limit - count),
        windowMs: config.windowMs,
        resetTime,
      });
    }

    return {
      partnerId,
      totalRequests,
      endpoints,
      generatedAt: new Date().toISOString(),
    };
  }

  async getWebhookLogsForPartner(
    partnerId: string,
    limit = 50,
    offset = 0,
  ): Promise<{ logs: any[]; total: number }> {
    const logsRes = await queryRead(
      `SELECT l.id, l.webhook_id AS "webhookId", l.event_type AS "eventType",
              l.payload, l.status, l.http_status AS "httpStatus",
              l.response_body AS "responseBody", l.error_message AS "errorMessage",
              l.duration_ms AS "durationMs", l.is_test AS "isTest",
              l.created_at AS "createdAt", w.url AS "webhookUrl"
       FROM webhook_delivery_logs l
       JOIN merchant_webhooks w ON l.webhook_id = w.id
       WHERE w.user_id = $1
       ORDER BY l.created_at DESC
       LIMIT $2 OFFSET $3`,
      [partnerId, limit, offset],
    );

    const countRes = await queryRead(
      `SELECT COUNT(*)
       FROM webhook_delivery_logs l
       JOIN merchant_webhooks w ON l.webhook_id = w.id
       WHERE w.user_id = $1`,
      [partnerId],
    );

    return {
      logs: logsRes.rows.map((row) => ({
        ...row,
        createdAt: new Date(row.createdAt),
      })),
      total: parseInt(countRes.rows[0].count, 10),
    };
  }
}
