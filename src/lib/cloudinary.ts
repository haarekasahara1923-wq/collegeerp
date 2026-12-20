import { v2 as cloudinary } from "cloudinary";
import { env } from "./env";

let configured = false;

function ensureConfigured() {
  if (configured) return;
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
}

export interface SignedUploadParams {
  timestamp: number;
  signature: string;
  folder: string;
  apiKey: string;
  cloudName: string;
}

export function createSignedUploadParams(
  tenantId: string,
  subFolder: string,
  resourceType: "image" | "raw" | "auto" = "auto"
): SignedUploadParams {
  ensureConfigured();
  const timestamp = Math.round(Date.now() / 1000);
  const folder = `collegeos/${tenantId}/${subFolder}`;
  const signature = env.CLOUDINARY_API_SECRET
    ? cloudinary.utils.api_sign_request(
        { timestamp, folder, resource_type: resourceType },
        env.CLOUDINARY_API_SECRET
      )
    : "dev-unsigned-signature";

  return {
    timestamp,
    signature,
    folder,
    apiKey: env.CLOUDINARY_API_KEY || "dev-key",
    cloudName: env.CLOUDINARY_CLOUD_NAME || "dev-cloud",
  };
}

export function getSignedPrivateUrl(
  publicId: string,
  expiresInSeconds = 300
): string {
  ensureConfigured();
  if (!env.CLOUDINARY_API_SECRET) {
    return `/api/files/mock?id=${encodeURIComponent(publicId)}`;
  }
  return cloudinary.utils.private_download_url(publicId, "pdf", {
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });
}
