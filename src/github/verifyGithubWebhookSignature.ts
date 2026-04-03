import { createHmac, timingSafeEqual } from "node:crypto";

type VerifyGithubWebhookSignatureInput = {
  secret: string;
  payload: string;
  signature: string;
};

const SIGNATURE_PREFIX = "sha256=";

export const signGithubWebhookPayload = ({
  secret,
  payload,
}: Omit<VerifyGithubWebhookSignatureInput, "signature">) =>
  `${SIGNATURE_PREFIX}${createHmac("sha256", secret).update(payload).digest("hex")}`;

export const verifyGithubWebhookSignature = ({
  secret,
  payload,
  signature,
}: VerifyGithubWebhookSignatureInput) => {
  if (!signature.startsWith(SIGNATURE_PREFIX)) {
    return false;
  }

  const expectedSignature = signGithubWebhookPayload({ secret, payload });
  const expectedBuffer = Buffer.from(expectedSignature);
  const actualBuffer = Buffer.from(signature);

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};
