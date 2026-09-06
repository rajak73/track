import { prisma } from "@growthos/db";
import { authorizeBrand, getStorage, tenantMediaKey } from "@growthos/core";
import { ALLOWED_UPLOAD_MIME, MAX_UPLOAD_BYTES, sniffMime } from "@growthos/integrations";
import { randomCode, ValidationError } from "@growthos/shared";
import { ok, withAuth } from "@/lib/api";

/** Multipart upload with size + sniffed MIME validation. */
export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "brand:update");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("file is required");
  if (file.size > MAX_UPLOAD_BYTES)
    throw new ValidationError(`File exceeds ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`);
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffMime(bytes);
  const allowed = sniffed ? ALLOWED_UPLOAD_MIME[sniffed] : undefined;
  if (!sniffed || !allowed) throw new ValidationError("Unsupported or unrecognised file type");
  const key = tenantMediaKey({
    organizationId: ctx.organizationId,
    brandId: params.brandId,
    scope: "uploads",
    name: `${Date.now()}-${randomCode(6)}.${allowed.ext}`,
  });
  const obj = await getStorage().put(key, bytes, sniffed);
  const asset = await prisma.mediaAsset.create({
    data: {
      brandId: params.brandId,
      kind: allowed.kind,
      storageKey: obj.key,
      url: obj.url,
      mimeType: sniffed,
      sizeBytes: obj.sizeBytes,
      source: "UPLOAD",
      label: file.name.slice(0, 120),
    },
  });
  return ok({ id: asset.id, url: asset.url, kind: asset.kind }, { status: 201 });
});
