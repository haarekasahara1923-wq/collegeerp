"use client";

import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface NotifRow {
  id: string;
  channel: string;
  title: string;
  body: string;
  status: string;
}

export default function CommunicationsPage() {
  const [logs, setLogs] = useState<NotifRow[]>([]);
  const [segment, setSegment] = useState("ALL");
  const [channel, setChannel] = useState("IN_APP");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  async function load() {
    const res = await fetch("/api/communications");
    if (res.ok) {
      const d = await res.json();
      setLogs(d.notifications ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ segment, channel, title, body }),
    });
    setTitle("");
    setBody("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Communications &amp; Bulk Notifications</h1>
        <p className="text-sm text-slate-500">
          Send targeted announcements via In-App, Resend Email, WhatsApp, or SMS adapters.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Broadcast Message</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSend} className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <Label>Target Audience</Label>
              <Select value={segment} onChange={(e) => setSegment(e.target.value)} className="mt-1">
                <option value="ALL">All Users</option>
                <option value="STUDENT">Students</option>
                <option value="STAFF">Staff / Faculty</option>
                <option value="CONSULTANT">Consultants</option>
              </Select>
            </div>
            <div>
              <Label>Channel</Label>
              <Select value={channel} onChange={(e) => setChannel(e.target.value)} className="mt-1">
                <option value="IN_APP">In-App</option>
                <option value="EMAIL">Email (Resend)</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="SMS">SMS (DLT)</option>
              </Select>
            </div>
            <div>
              <Label>Subject / Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Message</Label>
              <Input value={body} onChange={(e) => setBody(e.target.value)} required className="mt-1" />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit">
                <Send className="h-4 w-4" /> Send Broadcast
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Delivery Log ({logs.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {logs.map((l) => (
            <div key={l.id} className="p-2.5 border rounded flex justify-between items-center">
              <div>
                <span className="font-semibold">{l.title}</span>{" "}
                <span className="text-xs text-slate-500">— {l.body}</span>
              </div>
              <div className="flex gap-2">
                <Badge variant="secondary">{l.channel}</Badge>
                <Badge variant={l.status === "SENT" ? "success" : "danger"}>{l.status}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
