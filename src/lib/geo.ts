import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { institutes, tenantSettings } from "@/db/schema";

export interface CampusLocationConfig {
  lat: number;
  lng: number;
  radiusMeters: number;
  googleMapsUrl?: string;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function parseGoogleMapsCoords(
  input: string
): { lat: number; lng: number } | null {
  const s = input.trim();
  if (!s) return null;

  // Match @lat,lng or q=lat,lng or ll=lat,lng or plain "lat, lng"
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  ];

  for (const re of patterns) {
    const m = re.exec(s);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

export async function getAllCampusLocations(
  tenantId: string
): Promise<Record<string, CampusLocationConfig>> {
  const [settings] = await db
    .select({ statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);

  const cfg = (settings?.statutoryConfig ?? {}) as Record<string, unknown>;
  const locs = cfg.campusLocations as Record<string, CampusLocationConfig> | undefined;
  return locs ?? {};
}

export async function getInstituteCampusLocation(
  tenantId: string,
  instituteId?: string | null
): Promise<CampusLocationConfig | null> {
  const locs = await getAllCampusLocations(tenantId);
  if (instituteId && locs[instituteId]) {
    return locs[instituteId];
  }

  // Fallback to first institute in tenant
  const [firstInst] = await db
    .select({ id: institutes.id })
    .from(institutes)
    .where(and(eq(institutes.tenantId, tenantId), isNull(institutes.deletedAt)))
    .limit(1);

  if (firstInst && locs[firstInst.id]) {
    return locs[firstInst.id];
  }

  const firstKey = Object.keys(locs)[0];
  return firstKey ? locs[firstKey] : null;
}

export async function saveInstituteCampusLocation(
  tenantId: string,
  instituteId: string,
  loc: CampusLocationConfig | null
): Promise<void> {
  const [settings] = await db
    .select({ id: tenantSettings.id, statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);

  const currentCfg = ((settings?.statutoryConfig ?? {}) as Record<string, unknown>) || {};
  const currentLocs =
    ((currentCfg.campusLocations as Record<string, CampusLocationConfig>) ?? {});

  const nextLocs = { ...currentLocs };
  if (loc) {
    nextLocs[instituteId] = loc;
  } else {
    delete nextLocs[instituteId];
  }

  const nextCfg = { ...currentCfg, campusLocations: nextLocs };

  if (settings) {
    await db
      .update(tenantSettings)
      .set({ statutoryConfig: nextCfg, updatedAt: new Date() })
      .where(eq(tenantSettings.id, settings.id));
  } else {
    await db.insert(tenantSettings).values({
      tenantId,
      statutoryConfig: nextCfg,
    });
  }
}
