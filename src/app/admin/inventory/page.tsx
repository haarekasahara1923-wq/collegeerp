"use client";

import React, { useEffect, useState } from "react";
import {
  Package,
  Plus,
  Download,
  ArrowRightLeft,
  Trash2,
  History,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";
import { useUiPrefs } from "@/components/providers";

interface Inst {
  id: string;
  name: string;
}

interface IssueLog {
  id: string;
  quantity: number;
  issuedTo: string;
  issueDate: string;
  remarks?: string;
}

interface InventoryItem {
  id: string;
  itemCode: string;
  instituteId: string;
  instituteName: string;
  category: "FURNITURE_FIXTURES" | "CONSUMABLES";
  productName: string;
  purchaseDate: string;
  unitCostPaise: number;
  purchasedQty: number;
  totalPricePaise: number;
  issuedQty: number;
  issuedTo: string;
  balanceQty: number;
  depreciationRatePct: number;
  vendorOrBillNo?: string;
  yearsElapsed: number;
  depreciatedTotalPaise: number;
  balanceValuePaise: number;
  issueHistory: IssueLog[];
}

export default function InventoryStockPage() {
  const { selectedCollegeId } = useUiPrefs();
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);

  // Filters
  const [sectionFilter, setSectionFilter] = useState("");
  const [instFilter, setInstFilter] = useState(selectedCollegeId);
  const [searchTerm, setSearchTerm] = useState("");

  // Add Product Form
  const [instId, setInstId] = useState("");
  const [category, setCategory] = useState<"FURNITURE_FIXTURES" | "CONSUMABLES">(
    "FURNITURE_FIXTURES"
  );
  const [productName, setProductName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [unitCostRupees, setUnitCostRupees] = useState("1000");
  const [purchasedQty, setPurchasedQty] = useState("10");
  const [depRatePct, setDepRatePct] = useState("10");
  const [initialIssuedQty, setInitialIssuedQty] = useState("0");
  const [initialIssuedTo, setInitialIssuedTo] = useState("");
  const [vendorOrBillNo, setVendorOrBillNo] = useState("");
  const [msg, setMsg] = useState("");

  // Issue Stock Modal
  const [issuingItem, setIssuingItem] = useState<InventoryItem | null>(null);
  const [issueQty, setIssueQty] = useState("1");
  const [issuedTo, setIssuedTo] = useState("");
  const [issueDate, setIssueDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [issueRemarks, setIssueRemarks] = useState("");

  // History Modal
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (sectionFilter) params.set("category", sectionFilter);
    if (instFilter) params.set("instituteId", instFilter);
    const res = await fetch(`/api/admin/inventory?${params.toString()}`);
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setItems(d.items ?? []);
    if (!instId && d.institutes?.[0]) setInstId(d.institutes[0].id);
  }

  useEffect(() => {
    setInstFilter(selectedCollegeId);
    if (selectedCollegeId) setInstId(selectedCollegeId);
  }, [selectedCollegeId]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionFilter, instFilter]);

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const unitCostPaise = toPaise(unitCostRupees);
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ADD_PRODUCT",
        instituteId: instId,
        category,
        productName,
        purchaseDate,
        unitCostPaise,
        purchasedQty: Number(purchasedQty || 1),
        issuedQty: Number(initialIssuedQty || 0),
        issuedTo: initialIssuedTo,
        depreciationRatePct:
          category === "FURNITURE_FIXTURES" ? Number(depRatePct || 10) : 0,
        vendorOrBillNo,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Failed to add product");
      return;
    }
    setProductName("");
    setInitialIssuedQty("0");
    setInitialIssuedTo("");
    setVendorOrBillNo("");
    setMsg("Product added to Stock Register!");
    await load();
  }

  async function handleIssueStock(e: React.FormEvent) {
    e.preventDefault();
    if (!issuingItem) return;
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ISSUE_STOCK",
        itemId: issuingItem.id,
        quantity: Number(issueQty || 1),
        issuedTo,
        issueDate,
        remarks: issueRemarks,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      alert(d.error || "Failed to issue stock");
      return;
    }
    setIssuingItem(null);
    setIssuedTo("");
    setIssueRemarks("");
    await load();
  }

  async function handleDelete(itemId: string) {
    if (!window.confirm("Remove this item from Stock Register?")) return;
    await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "DELETE_PRODUCT", itemId }),
    });
    await load();
  }

  const liveTotalPaise =
    toPaise(unitCostRupees || "0") * Math.max(0, Number(purchasedQty || 0));

  const visibleItems = items.filter((it) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      it.productName.toLowerCase().includes(q) ||
      it.itemCode.toLowerCase().includes(q) ||
      it.issuedTo.toLowerCase().includes(q)
    );
  });

  const totalPurchasePaise = visibleItems.reduce(
    (s, it) => s + it.totalPricePaise,
    0
  );
  const totalDepreciatedPaise = visibleItems.reduce(
    (s, it) => s + it.depreciatedTotalPaise,
    0
  );
  const furnitureCount = visibleItems.filter(
    (it) => it.category === "FURNITURE_FIXTURES"
  ).length;
  const consumablesCount = visibleItems.filter(
    (it) => it.category === "CONSUMABLES"
  ).length;

  const pdfUrl = `/api/admin/inventory?format=pdf${
    sectionFilter ? `&category=${sectionFilter}` : ""
  }${instFilter ? `&instituteId=${instFilter}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Package className="h-6 w-6 text-blue-600" /> College Inventory &amp; Stock Register
          </h1>
          <p className="text-sm text-slate-500">
            Manage Furniture &amp; Fixtures (with year-wise depreciation) and Consumables stock, issue register &amp; balances.
          </p>
        </div>
        <a href={pdfUrl}>
          <Button>
            <Download className="h-4 w-4" /> Download Stock Register PDF
          </Button>
        </a>
      </div>

      {/* KPI Summary */}
      <div className="grid sm:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Total Purchase Value</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold">
            {formatPaise(totalPurchasePaise)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">
              Current Depreciated Value
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-blue-600">
            {formatPaise(totalDepreciatedPaise)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Furniture &amp; Fixtures</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-indigo-600">
            {furnitureCount} Items
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Consumables</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-emerald-600">
            {consumablesCount} Items
          </CardContent>
        </Card>
      </div>

      {/* Storekeeper Add Product Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Storekeeper: Add Product to Stock Register
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddProduct} className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <Label className="text-xs">College / Institute</Label>
              <Select
                value={instId}
                onChange={(e) => setInstId(e.target.value)}
                className="mt-1"
              >
                {institutes.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label className="text-xs">Section (Dropdown)</Label>
              <Select
                value={category}
                onChange={(e) => {
                  const val = e.target.value as "FURNITURE_FIXTURES" | "CONSUMABLES";
                  setCategory(val);
                  setDepRatePct(val === "FURNITURE_FIXTURES" ? "10" : "0");
                }}
                className="mt-1"
              >
                <option value="FURNITURE_FIXTURES">Furniture &amp; Fixtures</option>
                <option value="CONSUMABLES">Consumables</option>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Product Name</Label>
              <Input
                placeholder="e.g. Classroom Desk / A4 Paper"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Date of Purchase</Label>
              <Input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                required
                className="mt-1"
              />
            </div>

            <div>
              <Label className="text-xs">Cost of Product (₹ / Unit)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={unitCostRupees}
                onChange={(e) => setUnitCostRupees(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">No. of Products (Qty)</Label>
              <Input
                type="number"
                min="1"
                value={purchasedQty}
                onChange={(e) => setPurchasedQty(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Total Price (Auto: Qty × Cost)</Label>
              <div className="mt-1 h-10 px-3 rounded-md border bg-slate-50 dark:bg-slate-900 flex items-center font-bold text-sm text-emerald-600">
                {formatPaise(liveTotalPaise)}
              </div>
            </div>
            <div>
              <Label className="text-xs">
                {category === "FURNITURE_FIXTURES"
                  ? "Annual Depreciation (%)"
                  : "Depreciation % (N/A)"}
              </Label>
              <Input
                type="number"
                min="0"
                max="100"
                disabled={category !== "FURNITURE_FIXTURES"}
                value={depRatePct}
                onChange={(e) => setDepRatePct(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label className="text-xs">Initial Issued No. (Optional)</Label>
              <Input
                type="number"
                min="0"
                value={initialIssuedQty}
                onChange={(e) => setInitialIssuedQty(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Issued To Whom (Optional)</Label>
              <Input
                placeholder="Lab / Dept / Staff Name"
                value={initialIssuedTo}
                onChange={(e) => setInitialIssuedTo(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Vendor / Bill No. (Optional)</Label>
              <Input
                placeholder="Bill #123"
                value={vendorOrBillNo}
                onChange={(e) => setVendorOrBillNo(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" className="w-full">
                Add to Stock Register
              </Button>
            </div>
            {msg && (
              <div className="sm:col-span-4 text-xs font-medium text-emerald-600">
                {msg}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Stock Register Table */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">
              Stock Register ({visibleItems.length})
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={sectionFilter === "" ? "default" : "outline"}
                onClick={() => setSectionFilter("")}
              >
                All Sections
              </Button>
              <Button
                size="sm"
                variant={
                  sectionFilter === "FURNITURE_FIXTURES" ? "default" : "outline"
                }
                onClick={() => setSectionFilter("FURNITURE_FIXTURES")}
              >
                Furniture &amp; Fixtures
              </Button>
              <Button
                size="sm"
                variant={sectionFilter === "CONSUMABLES" ? "default" : "outline"}
                onClick={() => setSectionFilter("CONSUMABLES")}
              >
                Consumables
              </Button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              value={instFilter}
              onChange={(e) => setInstFilter(e.target.value)}
            >
              <option value="">All Colleges</option>
              {institutes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-slate-400" />
              <Input
                placeholder="Search by product name, code, or issued to..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Product &amp; Code</th>
                <th className="py-2 pr-3">Section</th>
                <th className="py-2 pr-3">Purchase Date</th>
                <th className="py-2 pr-3">Unit Cost</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Total Price</th>
                <th className="py-2 pr-3">Issued (To Whom)</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2 pr-3">Depreciated Value (Year-wise)</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleItems.map((it) => (
                <tr key={it.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-sm">{it.productName}</div>
                    <div className="font-mono text-slate-400">
                      {it.itemCode} {it.vendorOrBillNo ? `• ${it.vendorOrBillNo}` : ""}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge
                      variant={
                        it.category === "FURNITURE_FIXTURES" ? "default" : "secondary"
                      }
                    >
                      {it.category === "FURNITURE_FIXTURES"
                        ? "Furniture & Fixtures"
                        : "Consumables"}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 font-mono">{it.purchaseDate}</td>
                  <td className="py-2.5 pr-3">{formatPaise(it.unitCostPaise)}</td>
                  <td className="py-2.5 pr-3 font-semibold">{it.purchasedQty}</td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {formatPaise(it.totalPricePaise)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold">{it.issuedQty} issued</div>
                    <div className="text-slate-500 max-w-[160px] truncate">
                      {it.issuedTo || "—"}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge
                      variant={
                        it.balanceQty === 0
                          ? "danger"
                          : it.balanceQty <= 2
                          ? "warning"
                          : "success"
                      }
                    >
                      {it.balanceQty}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3">
                    {it.category === "FURNITURE_FIXTURES" ? (
                      <div>
                        <div className="font-semibold text-blue-600">
                          {formatPaise(it.depreciatedTotalPaise)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {it.yearsElapsed} yr(s) @ {it.depreciationRatePct}%/yr
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-semibold">
                          {formatPaise(it.balanceValuePaise)}
                        </div>
                        <div className="text-[10px] text-slate-400">Balance Val.</div>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={it.balanceQty <= 0}
                        onClick={() => {
                          setIssuingItem(it);
                          setIssueQty("1");
                          setIssuedTo("");
                          setIssueRemarks("");
                        }}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" /> Issue
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setHistoryItem(it)}
                        title="Issue History"
                      >
                        <History className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(it.id)}
                        className="text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-slate-500">
                    No inventory items added yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Issue Stock Modal */}
      {issuingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setIssuingItem(null)}
        >
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <CardTitle className="text-base">
                Issue Stock — {issuingItem.productName} (Available: {issuingItem.balanceQty})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleIssueStock} className="space-y-3">
                <div>
                  <Label className="text-xs">Quantity to Issue</Label>
                  <Input
                    type="number"
                    min="1"
                    max={issuingItem.balanceQty}
                    value={issueQty}
                    onChange={(e) => setIssueQty(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Issued To Whom (Room / Lab / Staff)</Label>
                  <Input
                    placeholder="e.g. Physics Lab / Prof. Sharma"
                    value={issuedTo}
                    onChange={(e) => setIssuedTo(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Issue Date</Label>
                  <Input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Remarks (Optional)</Label>
                  <Input
                    value={issueRemarks}
                    onChange={(e) => setIssueRemarks(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIssuingItem(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Confirm Issue</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Issue History Modal */}
      {historyItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setHistoryItem(null)}
        >
          <Card className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <CardTitle className="text-base">
                Issue Register History — {historyItem.productName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(historyItem.issueHistory ?? []).map((h) => (
                <div key={h.id} className="p-2.5 rounded border flex justify-between">
                  <div>
                    <div className="font-semibold">
                      Issued {h.quantity} unit(s) to {h.issuedTo}
                    </div>
                    {h.remarks && <div className="text-slate-500">{h.remarks}</div>}
                  </div>
                  <div className="font-mono text-slate-500">{h.issueDate}</div>
                </div>
              ))}
              {(historyItem.issueHistory ?? []).length === 0 && (
                <p className="text-slate-500">No issue transactions recorded yet.</p>
              )}
              <div className="flex justify-end pt-2">
                <Button size="sm" onClick={() => setHistoryItem(null)}>
                  Close
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
