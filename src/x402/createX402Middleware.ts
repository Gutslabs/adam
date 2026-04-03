import { createHmac, timingSafeEqual } from "node:crypto";

import type { MiddlewareHandler } from "hono";

import type { ProjectStore } from "../runtime/createProjectStore";
import type { OwsTreasuryService } from "../ows/createOwsTreasuryService";

export const signX402PaymentProof = ({
  secret,
  method,
  path,
  paymentAmount,
  timestamp,
}: {
  secret: string;
  method: string;
  path: string;
  paymentAmount: string;
  timestamp: string;
}) =>
  createHmac("sha256", secret)
    .update([method.toUpperCase(), path, paymentAmount, timestamp].join(":"))
    .digest("hex");

const verifyX402PaymentProof = ({
  providedProof,
  expectedProof,
}: {
  providedProof: string;
  expectedProof: string;
}) => {
  const provided = Buffer.from(providedProof, "utf8");
  const expected = Buffer.from(expectedProof, "utf8");

  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(provided, expected);
};

export const createX402Middleware = ({
  priceUsd,
  projectStore,
  treasuryService,
  verificationSecret,
  headerName = "x-x402-payment",
  proofHeaderName = "x-x402-proof",
  timestampHeaderName = "x-x402-timestamp",
  maxProofAgeMs = 5 * 60 * 1000,
}: {
  priceUsd: number;
  projectStore: ProjectStore;
  treasuryService?: Pick<OwsTreasuryService, "routeIncomingPayment">;
  verificationSecret?: string;
  headerName?: string;
  proofHeaderName?: string;
  timestampHeaderName?: string;
  maxProofAgeMs?: number;
}): MiddlewareHandler => {
  return async (c, next) => {
    if (!verificationSecret) {
      return c.json(
        {
          ok: false,
          error: "payment_verification_unconfigured",
        },
        503,
      );
    }

    const paymentHeader = c.req.header(headerName);

    if (!paymentHeader) {
      return c.json(
        {
          ok: false,
          error: "payment_required",
          priceUsd,
          headerName,
        },
        402,
      );
    }

    const timestampHeader = c.req.header(timestampHeaderName);
    const proofHeader = c.req.header(proofHeaderName);

    if (!timestampHeader || !proofHeader) {
      return c.json(
        {
          ok: false,
          error: "payment_verification_failed",
        },
        401,
      );
    }

    const timestampMs = Number(timestampHeader);

    if (
      !Number.isFinite(timestampMs) ||
      Math.abs(Date.now() - timestampMs) > maxProofAgeMs
    ) {
      return c.json(
        {
          ok: false,
          error: "payment_proof_expired",
        },
        401,
      );
    }

    const expectedProof = signX402PaymentProof({
      secret: verificationSecret,
      method: c.req.method,
      path: c.req.path,
      paymentAmount: paymentHeader,
      timestamp: timestampHeader,
    });

    if (
      !verifyX402PaymentProof({
        providedProof: proofHeader,
        expectedProof,
      })
    ) {
      return c.json(
        {
          ok: false,
          error: "payment_verification_failed",
        },
        401,
      );
    }

    const paidAmount = Number(paymentHeader);

    if (!Number.isFinite(paidAmount) || paidAmount < priceUsd) {
      return c.json(
        {
          ok: false,
          error: "insufficient_payment",
          priceUsd,
          paidAmount: Number.isFinite(paidAmount) ? paidAmount : null,
        },
        402,
      );
    }

    await projectStore.recordRevenue({
      amountUsd: paidAmount,
      source: "x402_api_call",
      reference: c.req.path,
      metadata: {
        headerName,
      },
    });

    await treasuryService?.routeIncomingPayment({
      amountUsd: paidAmount,
      source: "x402_api_call",
      reference: c.req.path,
      metadata: {
        headerName,
      },
    });

    await projectStore.recordActivity({
      kind: "payment",
      message: `Received x402 payment: +$${paidAmount.toFixed(2)} routed to treasury`,
      metadata: {
        path: c.req.path,
      },
    });

    c.set("x402PaymentUsd", paidAmount);
    await next();
  };
};
