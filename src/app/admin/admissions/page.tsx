"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, Award, ArrowRightCircle, Upload, FileText, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface Inst { id: string; name: string }
interface Prog {
  id: string;
  name: string;
  code: string;
  degreeLevel: string;
  totalSemesters: number;
  standardFeePaise: number;
  instituteId: string;
}
interface Consultant {
  id: string;
  name: string;
  phone: string;
  referralCode: string;
  status: string;
}
interface Application {
  id: string;
  applicationNumber: string;
  enrollmentNumber: string | null;
  fullName: string;
  phone: string;
  category: string;
  meritScore: number;
  netFeePaise: number;
  status: string;
  convertedStudentId: string | null;
}

interface UploadedDoc {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export default function AdmissionsPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  // Attribution
  const [attributionType, setAttributionType] = useState<"DIRECT" | "CONSULTANT">("DIRECT");
  const [consultantQuery, setConsultantQuery] = useState("");
  const [selectedConsultantId, setSelectedConsultantId] = useState("");
  const [newConsultantPhone, setNewConsultantPhone] = useState("");

  // Personal fields
  const [instituteId, setInstituteId] = useState("");
  const [enrollmentNumber, setEnrollmentNumber] = useState("");
  const [admissionDate, setAdmissionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [academicSession, setAcademicSession] = useState("2026-27");
  const [fullName, setFullName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [motherName, setMotherName] = useState("");
  const [dob, setDob] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNo, setWhatsappNo] = useState("");
  const [email, setEmail] = useState("");
  const [meritPct, setMeritPct] = useState("85");
  const [category, setCategory] = useState("GENERAL");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [samagraId, setSamagraId] = useState("");
  const [aparId, setAparId] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  // Documents
  const [showDocs, setShowDocs] = useState(false);
  const [documentsJson, setDocumentsJson] = useState<Record<string, UploadedDoc>>({});

  // Academic & Fee
  const [programId, setProgramId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("1");
  const [standardFeeRupees, setStandardFeeRupees] = useState("0");
  const [waiverRupees, setWaiverRupees] = useState("0");
  const [scholarshipRupees, setScholarshipRupees] = useState("0");
  const [previousDuesRupees, setPreviousDuesRupees] = useState("0");

  const [showForm, setShowForm] = useState(false);
  const [lastSubmittedAppId, setLastSubmittedAppId] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState("");

  async function load() {
    const res = await fetch("/api/admissions");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    setConsultants(d.consultants ?? []);
    setApplications(d.applications ?? []);
    if (!instituteId && d.institutes?.[0]) setInstituteId(d.institutes[0].id);
    if (!programId && d.programs?.[0]) {
      setProgramId(d.programs[0].id);
      setStandardFeeRupees(String((d.programs[0].standardFeePaise ?? 0) / 100));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const docList = [
    "Aadhaar Card",
    "PAN Card",
    "10th Marksheet",
    "12th Marksheet",
    "1st Year Marksheet",
    "2nd Year Marksheet",
    "3rd Year Marksheet",
    "Samagra ID",
    "APAAR ID",
    "Caste Certificate",
    "Bank Passbook 1st Page",
    "Photo",
    "TC (Transfer Certificate)",
    "Migration Certificate",
  ];

  const matchingConsultants = consultants.filter((c) => {
    const q = consultantQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.includes(q);
  });

  const netFeeRupees = Math.max(
    0,
    Number(previousDuesRupees || 0) +
      Number(standardFeeRupees || 0) -
      Number(waiverRupees || 0) -
      Number(scholarshipRupees || 0)
  );

  function handleProgramChange(nextProgId: string) {
    setProgramId(nextProgId);
    const prog = programs.find((p) => p.id === nextProgId);
    if (prog) {
      setStandardFeeRupees(String((prog.standardFeePaise ?? 0) / 100));
    }
  }

  function handleFileChange(docLabel: string, file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      setDocumentsJson((prev) => ({
        ...prev,
        [docLabel]: {
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          dataUrl,
        },
      }));
    };
    reader.readAsDataURL(file);
  }

  async function createApplication(e: React.FormEvent) {
    e.preventDefault();
    setNoticeMsg("");
    const res = await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_APPLICATION",
        instituteId,
        programId,
        attributionType,
        consultantId:
          attributionType === "CONSULTANT" && selectedConsultantId
            ? selectedConsultantId
            : undefined,
        newConsultantName:
          attributionType === "CONSULTANT" && !selectedConsultantId
            ? consultantQuery
            : undefined,
        newConsultantPhone:
          attributionType === "CONSULTANT" && !selectedConsultantId
            ? newConsultantPhone
            : undefined,
        enrollmentNumber,
        admissionDate,
        academicSession,
        fullName,
        fatherName,
        motherName,
        dob,
        address,
        phone,
        whatsappNo: whatsappNo || phone,
        email,
        category,
        meritScore: Math.round(Number(meritPct || 0) * 100),
        aadhaarNumber,
        panNumber,
        samagraId,
        aparId,
        bankName,
        bankAccountNo,
        ifscCode,
        semesterNumber: Number(semesterNumber || 1),
        standardFeePaise: toPaise(standardFeeRupees),
        waiverPaise: toPaise(waiverRupees),
        scholarshipPaise: toPaise(scholarshipRupees),
        previousDuesPaise: toPaise(previousDuesRupees),
        documentsJson,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to submit application");
      return;
    }

    setLastSubmittedAppId(data.application?.id ?? null);
    setNoticeMsg(
      data.newConsultantPending
        ? "Application submitted! New Consultant saved & real-time approval notification sent to Super Admin."
        : "Application submitted successfully! You can download PDF or DOCX below."
    );

    setEnrollmentNumber("");
    setAdmissionDate(new Date().toISOString().slice(0, 10));
    setAcademicSession("2026-27");
    setFullName("");
    setFatherName("");
    setMotherName("");
    setDob("");
    setAddress("");
    setPhone("");
    setWhatsappNo("");
    setEmail("");
    setAadhaarNumber("");
    setPanNumber("");
    setSamagraId("");
    setAparId("");
    setBankName("");
    setBankAccountNo("");
    setIfscCode("");
    setDocumentsJson({});
    await load();
  }

  async function runMeritList() {
    if (!programId) return;
    await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "GENERATE_MERIT_LIST", programId }),
    });
    await load();
  }

  function openNewForm() {
    setAttributionType("DIRECT");
    setConsultantQuery("");
    setSelectedConsultantId("");
    setNewConsultantPhone("");
    setEnrollmentNumber("");
    setAdmissionDate(new Date().toISOString().slice(0, 10));
    setAcademicSession("2026-27");
    setFullName("");
    setFatherName("");
    setMotherName("");
    setDob("");
    setAddress("");
    setPhone("");
    setWhatsappNo("");
    setEmail("");
    setMeritPct("85");
    setCategory("GENERAL");
    setAadhaarNumber("");
    setPanNumber("");
    setSamagraId("");
    setAparId("");
    setBankName("");
    setBankAccountNo("");
    setIfscCode("");
    setDocumentsJson({});
    setShowDocs(false);
    setWaiverRupees("0");
    setScholarshipRupees("0");
    setPreviousDuesRupees("0");
    setShowForm(true);
  }

  async function convertToStudent(applicationId: string) {
    await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CONVERT_TO_STUDENT", applicationId }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Admissions CRM &amp; Application Form</h1>
          <p className="text-sm text-slate-500">
            Complete student admission form with Direct/Consultant attribution, document uploads, fee calculation &amp; PDF/DOCX export.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={openNewForm}>
            <UserPlus className="h-4 w-4" /> Add Student
          </Button>
          <Button variant="outline" onClick={runMeritList}>
            <Award className="h-4 w-4" /> Generate Merit List
          </Button>
        </div>
      </div>

      {noticeMsg && lastSubmittedAppId && (
        <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 text-sm flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium text-emerald-800 dark:text-emerald-200">{noticeMsg}</span>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/admissions/${lastSubmittedAppId}/download?format=pdf`}>
              <Button type="button" size="sm">
                <FileText className="h-4 w-4" /> Download Form PDF + Attached Docs
              </Button>
            </a>
            <a href={`/api/admissions/${lastSubmittedAppId}/download?format=docx`}>
              <Button type="button" size="sm" variant="outline">
                <FileDown className="h-4 w-4" /> Download Form DOCX + Attached Docs
              </Button>
            </a>
          </div>
        </div>
      )}

      {showForm && (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" /> New Student Application Form
          </CardTitle>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>
            Close Form
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={createApplication} className="space-y-6">
            {/* Section 1: Institute & Attribution */}
            <div className="grid sm:grid-cols-3 gap-4 p-4 rounded-lg border bg-slate-50/50 dark:bg-slate-900/50">
              <div>
                <Label>Institute</Label>
                <Select value={instituteId} onChange={(e) => setInstituteId(e.target.value)} className="mt-1">
                  {institutes.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Consultant Attribution</Label>
                <Select
                  value={attributionType}
                  onChange={(e) => {
                    const val = e.target.value as "DIRECT" | "CONSULTANT";
                    setAttributionType(val);
                    setSelectedConsultantId("");
                    setConsultantQuery("");
                  }}
                  className="mt-1"
                >
                  <option value="DIRECT">Direct</option>
                  <option value="CONSULTANT">Consultant</option>
                </Select>
              </div>

              {attributionType === "CONSULTANT" && (
                <div className="sm:col-span-3 grid sm:grid-cols-2 gap-3 p-3 rounded border bg-white dark:bg-slate-950">
                  <div>
                    <Label>Consultant Name (Type to search or enter new)</Label>
                    <Input
                      value={consultantQuery}
                      onChange={(e) => {
                        setConsultantQuery(e.target.value);
                        setSelectedConsultantId("");
                      }}
                      placeholder="Type consultant name or mobile..."
                      required
                      className="mt-1"
                    />
                    {consultantQuery && !selectedConsultantId && matchingConsultants.length > 0 && (
                      <div className="mt-1 max-h-32 overflow-y-auto border rounded divide-y text-xs bg-white dark:bg-slate-900">
                        {matchingConsultants.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedConsultantId(c.id);
                              setConsultantQuery(`${c.name} (${c.phone})`);
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 dark:hover:bg-slate-800 flex justify-between"
                          >
                            <span>{c.name}</span>
                            <span className="font-mono text-slate-500">{c.phone}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!selectedConsultantId && (
                    <div>
                      <Label>New Consultant Mobile No. (Notifies Super Admin)</Label>
                      <Input
                        value={newConsultantPhone}
                        onChange={(e) => setNewConsultantPhone(e.target.value)}
                        placeholder="10-digit mobile for new consultant"
                        required
                        className="mt-1"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Section 2: Personal & KYC Details */}
            <div>
              <h3 className="font-semibold text-sm mb-3">1. Personal, Identity &amp; Bank Details</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <Label>Enrollment No. (Optional)</Label>
                  <Input value={enrollmentNumber} onChange={(e) => setEnrollmentNumber(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Date of Admission *</Label>
                  <Input type="date" value={admissionDate} onChange={(e) => setAdmissionDate(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label>Session *</Label>
                  <Input value={academicSession} onChange={(e) => setAcademicSession(e.target.value)} placeholder="e.g. 2026-27" required className="mt-1" />
                </div>
                <div>
                  <Label>Applicant Name *</Label>
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label>Father&apos;s Name</Label>
                  <Input value={fatherName} onChange={(e) => setFatherName(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Mother&apos;s Name</Label>
                  <Input value={motherName} onChange={(e) => setMotherName(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Date of Birth</Label>
                  <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Address</Label>
                  <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Mobile No. *</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label>WhatsApp No.</Label>
                  <Input value={whatsappNo} onChange={(e) => setWhatsappNo(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Mail ID</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Percent (%)</Label>
                  <Input type="number" step="0.01" value={meritPct} onChange={(e) => setMeritPct(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Caste / Category</Label>
                  <Select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1">
                    <option value="GENERAL">General</option>
                    <option value="OBC">OBC</option>
                    <option value="SC">SC</option>
                    <option value="ST">ST</option>
                    <option value="EWS">EWS</option>
                  </Select>
                </div>
                <div>
                  <Label>Aadhaar No.</Label>
                  <Input value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>PAN No.</Label>
                  <Input value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} className="mt-1" />
                </div>
                <div>
                  <Label>Samagra ID No.</Label>
                  <Input value={samagraId} onChange={(e) => setSamagraId(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>APAAR ID No.</Label>
                  <Input value={aparId} onChange={(e) => setAparId(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Bank Name</Label>
                  <Input value={bankName} onChange={(e) => setBankName(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Bank Account No.</Label>
                  <Input value={bankAccountNo} onChange={(e) => setBankAccountNo(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>IFSC Code</Label>
                  <Input value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} className="mt-1 font-mono" />
                </div>
              </div>
            </div>

            {/* Section 3: Academic & Fee Calculation */}
            <div>
              <h3 className="font-semibold text-sm mb-3">2. Academic &amp; Net Fee Calculation</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <Label>Course / Program</Label>
                  <Select value={programId} onChange={(e) => handleProgramChange(e.target.value)} className="mt-1">
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.degreeLevel})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Semester / Year</Label>
                  <Input type="number" min={1} max={12} value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Standard Course Fee (₹)</Label>
                  <Input type="number" value={standardFeeRupees} onChange={(e) => setStandardFeeRupees(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Waiver (₹)</Label>
                  <Input type="number" value={waiverRupees} onChange={(e) => setWaiverRupees(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Scholarship — Caste-wise (₹)</Label>
                  <Input type="number" value={scholarshipRupees} onChange={(e) => setScholarshipRupees(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Previous Dues (₹)</Label>
                  <Input type="number" value={previousDuesRupees} onChange={(e) => setPreviousDuesRupees(e.target.value)} className="mt-1" />
                </div>
              </div>
              <div className="mt-3 p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex items-center justify-between text-sm">
                <span>Net Payable Fee (Previous Dues + Fee - Waiver - Scholarship):</span>
                <strong className="text-lg text-blue-700 dark:text-blue-300">
                  ₹{netFeeRupees.toLocaleString("en-IN")}
                </strong>
              </div>
            </div>

            {/* Section 4: Upload Documents (No Size Limit) */}
            <div>
              <Button type="button" variant="outline" onClick={() => setShowDocs((s) => !s)}>
                <Upload className="h-4 w-4" />
                {showDocs ? "Hide Document Upload Boxes" : "Upload Documents (PDF / JPEG — No Size Limit)"}
              </Button>

              {showDocs && (
                <div className="mt-3 grid sm:grid-cols-3 gap-3 p-4 rounded-lg border">
                  {docList.map((docLabel) => (
                    <div key={docLabel} className="space-y-1">
                      <Label className="text-xs">{docLabel}</Label>
                      <Input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        onChange={(e) => handleFileChange(docLabel, e.target.files?.[0] ?? null)}
                        className="text-xs"
                      />
                      {documentsJson[docLabel] && (
                        <div className="text-[11px] text-emerald-600 truncate">
                          ✓ {documentsJson[docLabel].name}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {noticeMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>{noticeMsg}</span>
                {lastSubmittedAppId && (
                  <div className="flex gap-2">
                    <a href={`/api/admissions/${lastSubmittedAppId}/download?format=pdf`}>
                      <Button type="button" size="sm" variant="outline">
                        <FileText className="h-3.5 w-3.5" /> Download PDF + Docs
                      </Button>
                    </a>
                    <a href={`/api/admissions/${lastSubmittedAppId}/download?format=docx`}>
                      <Button type="button" size="sm" variant="outline">
                        <FileDown className="h-3.5 w-3.5" /> Download DOCX + Docs
                      </Button>
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit">Submit Admission Application</Button>
              {lastSubmittedAppId && (
                <>
                  <a href={`/api/admissions/${lastSubmittedAppId}/download?format=pdf`}>
                    <Button type="button" variant="outline">
                      <FileText className="h-4 w-4" /> Download Form PDF + Attached Docs
                    </Button>
                  </a>
                  <a href={`/api/admissions/${lastSubmittedAppId}/download?format=docx`}>
                    <Button type="button" variant="outline">
                      <FileDown className="h-4 w-4" /> Download Form DOCX + Attached Docs
                    </Button>
                  </a>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Submitted Applications ({applications.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">App No / Enroll</th>
                <th className="py-2 pr-4">Applicant</th>
                <th className="py-2 pr-4">Category / %</th>
                <th className="py-2 pr-4">Net Fee</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Actions &amp; Form Downloads</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {applications.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">
                    {a.applicationNumber}
                    {a.enrollmentNumber ? <div className="text-slate-500">{a.enrollmentNumber}</div> : null}
                  </td>
                  <td className="py-2.5 pr-4 font-medium">
                    {a.fullName} <span className="text-xs text-slate-500">({a.phone})</span>
                  </td>
                  <td className="py-2.5 pr-4 text-xs">
                    {a.category} &bull; {(a.meritScore / 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 pr-4 font-semibold">{formatPaise(a.netFeePaise)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={a.status === "ADMITTED" ? "success" : "warning"}>{a.status}</Badge>
                  </td>
                  <td className="py-2.5 flex flex-wrap gap-1.5">
                    <a href={`/api/admissions/${a.id}/download?format=pdf`}>
                      <Button size="sm" variant="outline">PDF</Button>
                    </a>
                    <a href={`/api/admissions/${a.id}/download?format=docx`}>
                      <Button size="sm" variant="outline">DOCX</Button>
                    </a>
                    {!a.convertedStudentId && (
                      <Button size="sm" onClick={() => convertToStudent(a.id)}>
                        <ArrowRightCircle className="h-3.5 w-3.5" /> Convert to Student
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No applications submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
