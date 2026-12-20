export interface MeritApplicant {
  applicationId: string;
  fullName: string;
  category: string;
  quota: string;
  meritScore: number;
  entranceScore: number;
  dob?: string | null;
}

export interface SeatAllocationBucket {
  category: string;
  quota: string;
  availableSeats: number;
}

export interface MeritAllocationResult {
  applicationId: string;
  rank: number;
  allocatedCategory: string;
  status: "SELECTED" | "WAITLISTED";
}

export function generateMeritAllocation(
  applicants: MeritApplicant[],
  buckets: SeatAllocationBucket[]
): MeritAllocationResult[] {
  const sorted = [...applicants].sort((a, b) => {
    if (b.meritScore !== a.meritScore) return b.meritScore - a.meritScore;
    if (b.entranceScore !== a.entranceScore) return b.entranceScore - a.entranceScore;
    return (a.dob ?? "9999").localeCompare(b.dob ?? "9999");
  });

  const remaining = new Map<string, number>();
  for (const b of buckets) {
    remaining.set(`${b.category}:${b.quota}`, Math.max(0, b.availableSeats));
  }

  return sorted.map((app, index) => {
    const specificKey = `${app.category}:${app.quota}`;
    const generalKey = `GENERAL:${app.quota}`;

    const specificSeats = remaining.get(specificKey) ?? 0;
    if (specificSeats > 0) {
      remaining.set(specificKey, specificSeats - 1);
      return {
        applicationId: app.applicationId,
        rank: index + 1,
        allocatedCategory: app.category,
        status: "SELECTED",
      };
    }

    const generalSeats = remaining.get(generalKey) ?? 0;
    if (app.category !== "GENERAL" && generalSeats > 0) {
      remaining.set(generalKey, generalSeats - 1);
      return {
        applicationId: app.applicationId,
        rank: index + 1,
        allocatedCategory: "GENERAL",
        status: "SELECTED",
      };
    }

    return {
      applicationId: app.applicationId,
      rank: index + 1,
      allocatedCategory: app.category,
      status: "WAITLISTED",
    };
  });
}
