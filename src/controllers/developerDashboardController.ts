import logger from "../utils/logger";
import { Request, Response } from "express";
import { DeveloperDashboardService } from "../services/developerDashboardService";
import { MerchantWebhookService } from "../services/merchantWebhookService";
import { ERROR_CODES } from "../constants/errorCodes";
import { createError } from "../middleware/errorHandler";

const service = new DeveloperDashboardService();
const webhookService = new MerchantWebhookService();

export class DeveloperDashboardController {
  /**
   * GET /api/developer/dashboard
   * Returns rate limit usage stats for the authenticated partner
   */
  static async getDashboard(req: Request, res: Response) {
    try {
      const partnerId = (req as any).user?.id;
      if (!partnerId) {
        throw createError(ERROR_CODES.UNAUTHORIZED, "Unauthorized", {
          error: "Unauthorized",
        });
      }

      const stats = await service.getUsageStats(partnerId);
      return res.json(stats);
    } catch (error) {
      logger.error("Developer dashboard error:", error);
      throw createError(
        ERROR_CODES.INTERNAL_ERROR,
        "Failed to fetch dashboard stats",
      );
    }
  }

  /**
   * GET /api/developer/webhooks/deliveries
   * Returns list of webhook delivery logs for the authenticated partner
   */
  static async getWebhookDeliveries(req: Request, res: Response) {
    try {
      const partnerId = (req as any).user?.id;
      if (!partnerId) {
        throw createError(ERROR_CODES.UNAUTHORIZED, "Unauthorized", {
          error: "Unauthorized",
        });
      }

      const limit = Math.min(parseInt(String(req.query.limit ?? "50"), 10) || 50, 100);
      const offset = parseInt(String(req.query.offset ?? "0"), 10) || 0;

      const result = await service.getWebhookLogsForPartner(partnerId, limit, offset);
      return res.json(result);
    } catch (error) {
      logger.error("Developer dashboard webhook deliveries error:", error);
      throw createError(
        ERROR_CODES.INTERNAL_ERROR,
        "Failed to fetch webhook deliveries",
      );
    }
  }

  /**
   * POST /api/developer/webhooks/deliveries/:logId/retry
   * Triggers an immediate retry for a failed webhook delivery
   */
  static async retryWebhookDelivery(req: Request, res: Response) {
    try {
      const partnerId = (req as any).user?.id;
      if (!partnerId) {
        throw createError(ERROR_CODES.UNAUTHORIZED, "Unauthorized", {
          error: "Unauthorized",
        });
      }

      const { logId } = req.params;
      if (!logId) {
        return res.status(400).json({ error: "Missing logId parameter" });
      }

      const result = await webhookService.retryWebhook(logId, partnerId);
      return res.json({ success: true, delivery: result });
    } catch (error: any) {
      logger.error("Developer dashboard webhook retry error:", error);
      const statusCode = error.message.includes("not found") ? 404 : 500;
      return res.status(statusCode).json({ error: error.message || "Failed to retry webhook" });
    }
  }
}
