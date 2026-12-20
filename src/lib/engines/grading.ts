export interface CourseGradeResult {
  gradeLetter: string;
  gradePoint: number;
  passed: boolean;
}

export function computeCourseGrade(
  obtainedMarks: number,
  maxMarks: number,
  isAbsent: boolean,
  minPassPct = 40
): CourseGradeResult {
  if (isAbsent) {
    return { gradeLetter: "Ab", gradePoint: 0, passed: false };
  }
  const pct = maxMarks > 0 ? (obtainedMarks / maxMarks) * 100 : 0;
  if (pct < minPassPct) {
    return { gradeLetter: "F", gradePoint: 0, passed: false };
  }
  if (pct >= 90) return { gradeLetter: "O", gradePoint: 10, passed: true };
  if (pct >= 80) return { gradeLetter: "A+", gradePoint: 9, passed: true };
  if (pct >= 70) return { gradeLetter: "A", gradePoint: 8, passed: true };
  if (pct >= 60) return { gradeLetter: "B+", gradePoint: 7, passed: true };
  if (pct >= 55) return { gradeLetter: "B", gradePoint: 6, passed: true };
  if (pct >= 50) return { gradeLetter: "C", gradePoint: 5, passed: true };
  return { gradeLetter: "P", gradePoint: 4, passed: true };
}

export interface SgpaCgpaOutput {
  totalCredits: number;
  earnedCredits: number;
  sgpa: number;
  cgpa: number;
  resultStatus: "PASS" | "BACKLOG";
}

export function computeSgpaCgpa(
  courseItems: Array<{ credits: number; gradePoint: number; passed: boolean }>,
  previousTotalCredits = 0,
  previousWeightedPoints = 0
): SgpaCgpaOutput {
  let totalCredits = 0;
  let earnedCredits = 0;
  let weightedPoints = 0;
  let hasBacklog = false;

  for (const c of courseItems) {
    totalCredits += c.credits;
    weightedPoints += c.credits * c.gradePoint;
    if (c.passed) {
      earnedCredits += c.credits;
    } else {
      hasBacklog = true;
    }
  }

  const sgpa = totalCredits > 0 ? Number((weightedPoints / totalCredits).toFixed(2)) : 0;
  const cumCredits = previousTotalCredits + totalCredits;
  const cumWeighted = previousWeightedPoints + weightedPoints;
  const cgpa = cumCredits > 0 ? Number((cumWeighted / cumCredits).toFixed(2)) : 0;

  return {
    totalCredits,
    earnedCredits,
    sgpa,
    cgpa,
    resultStatus: hasBacklog ? "BACKLOG" : "PASS",
  };
}
