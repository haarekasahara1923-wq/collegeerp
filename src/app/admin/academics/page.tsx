"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, Calendar, Layers, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Inst { id: string; name: string; shortName: string }
interface Dept { id: string; code: string; name: string; instituteId: string }
interface Prog {
  id: string;
  code: string;
  name: string;
  degreeLevel: string;
  durationYears: number;
  totalSemesters: number;
  minCreditsRequired: number;
  standardFeePaise: number;
  nepMultipleExit: boolean;
}
interface Course {
  id: string;
  code: string;
  name: string;
  courseType: string;
  credits: number;
  semesterNumber: number;
}

export default function AcademicsPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [instituteId, setInstituteId] = useState("");

  // Forms
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [progCode, setProgCode] = useState("");
  const [progName, setProgName] = useState("");
  const [degreeLevel, setDegreeLevel] = useState("UG");
  const [standardFeeRupees, setStandardFeeRupees] = useState("45000");
  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseType, setCourseType] = useState("CORE");
  const [credits, setCredits] = useState(4);

  async function load() {
    const res = await fetch("/api/academics");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setDepartments(d.departments ?? []);
    setPrograms(d.programs ?? []);
    setCourses(d.courses ?? []);
    if (!instituteId && d.institutes?.[0]) setInstituteId(d.institutes[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createDept(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/academics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "DEPARTMENT", instituteId, code: deptCode, name: deptName }),
    });
    setDeptCode("");
    setDeptName("");
    await load();
  }

  async function createProgram(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/academics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "PROGRAM",
        instituteId,
        code: progCode,
        name: progName,
        degreeLevel,
        durationYears: degreeLevel === "PG" ? 2 : 4,
        totalSemesters: degreeLevel === "PG" ? 4 : 8,
        minCreditsRequired: degreeLevel === "PG" ? 80 : 160,
        standardFeePaise: Math.round(Number(standardFeeRupees || 0) * 100),
        nepMultipleExit: true,
      }),
    });
    setProgCode("");
    setProgName("");
    await load();
  }

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/academics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "COURSE",
        instituteId,
        semesterNumber: 1,
        code: courseCode,
        name: courseName,
        courseType,
        credits: Number(credits),
      }),
    });
    setCourseCode("");
    setCourseName("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Academics (NEP 2020 &amp; CBCS)</h1>
          <p className="text-sm text-slate-500">
            Configure Departments, Programs with Multiple Entry/Exit, and CBCS Courses.
          </p>
        </div>
        <div className="w-72">
          <Label className="text-xs">Active Institute</Label>
          <Select value={instituteId} onChange={(e) => setInstituteId(e.target.value)}>
            {institutes.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.shortName})
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4" /> Add Department
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createDept} className="space-y-3">
              <Input
                placeholder="Code (e.g. CSE)"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                required
              />
              <Input
                placeholder="Department Name"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                required
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-4 w-4" /> Add Department
              </Button>
            </form>
            <div className="mt-4 space-y-1 text-xs">
              {departments.map((d) => (
                <div key={d.id} className="flex justify-between py-1 border-b">
                  <span>{d.name}</span>
                  <Badge variant="secondary">{d.code}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> Add Program (NEP 2020)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createProgram} className="space-y-3">
              <Input
                placeholder="Code (e.g. BTECH-CSE)"
                value={progCode}
                onChange={(e) => setProgCode(e.target.value)}
                required
              />
              <Input
                placeholder="Program Name (e.g. B.Tech CSE)"
                value={progName}
                onChange={(e) => setProgName(e.target.value)}
                required
              />
              <Select value={degreeLevel} onChange={(e) => setDegreeLevel(e.target.value)}>
                <option value="UG">UG (4-Yr NEP Honours/Research)</option>
                <option value="PG">PG (2-Yr Master)</option>
                <option value="DIPLOMA">Diploma</option>
                <option value="PHD">PhD</option>
                <option value="CERTIFICATE">Certificate</option>
              </Select>
              <Input
                type="number"
                placeholder="Standard Fee (₹)"
                value={standardFeeRupees}
                onChange={(e) => setStandardFeeRupees(e.target.value)}
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-4 w-4" /> Add Program
              </Button>
            </form>
            <div className="mt-4 space-y-1 text-xs">
              {programs.map((p) => (
                <div key={p.id} className="flex justify-between py-1 border-b">
                  <span>
                    {p.name} ({p.totalSemesters} Sem)
                  </span>
                  <Badge>{p.minCreditsRequired} Cr</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="h-4 w-4" /> Add CBCS Course / Subject
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createCourse} className="space-y-3">
              <Input
                placeholder="Course Code (e.g. CS101)"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                required
              />
              <Input
                placeholder="Course Title"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <Select value={courseType} onChange={(e) => setCourseType(e.target.value)}>
                  <option value="CORE">Core</option>
                  <option value="DSE">DSE</option>
                  <option value="GE">Generic Elective</option>
                  <option value="SEC">Skill Enhancement</option>
                  <option value="AECC">Ability Enhancement</option>
                  <option value="VAC">Value-Added</option>
                  <option value="INTERNSHIP">Internship</option>
                </Select>
                <Input
                  type="number"
                  min={0}
                  max={20}
                  value={credits}
                  onChange={(e) => setCredits(Number(e.target.value))}
                  placeholder="Credits"
                />
              </div>
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-4 w-4" /> Add Course
              </Button>
            </form>
            <div className="mt-4 space-y-1 text-xs max-h-48 overflow-y-auto">
              {courses.map((c) => (
                <div key={c.id} className="flex justify-between py-1 border-b">
                  <span>
                    {c.code} — {c.name}
                  </span>
                  <Badge variant="secondary">
                    {c.courseType} ({c.credits} Cr)
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
