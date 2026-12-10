import { Router } from "express";
import { lookupCnpj, normalizeCnpjDigits } from "../lib/cnpjLookup.js";
import { asyncHandler, requireAuth, requirePasswordCurrent } from "../middleware/auth.js";

export const cnpjRouter = Router();

cnpjRouter.get(
  "/api/cnpj/:cnpj",
  requireAuth,
  requirePasswordCurrent,
  asyncHandler(async (req, res) => {
    const digits = normalizeCnpjDigits(req.params.cnpj || "");
    try {
      const data = await lookupCnpj(digits);
      res.json({ data });
    } catch (error) {
      const status = Number((error as { status?: number })?.status) || 502;
      const message = error instanceof Error ? error.message : "Falha ao consultar CNPJ.";
      res.status(status).json({ error: message });
    }
  }),
);
