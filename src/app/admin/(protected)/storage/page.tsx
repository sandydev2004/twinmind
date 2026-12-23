"use client";

import { useEffect, useState } from "react";
import { AlertCircle, HardDrive } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

interface AdminStorageData {
  objectStorageConfigured: boolean;
  bucketConfigured: boolean;
  summary: {
    totalSources: number;
    totalBytes: number;
    storedInObjectStorage: number;
    indexedCount: number;
    failedCount: number;
  };
  sources: Array<{
    id: string;
    title: string;
    source_type: string;
    folder: string;
    has_storage_object: boolean;
    file_size_bytes: number;
    status: string;
    chunk_count: number;
    owner_email: string;
    created_at: string;
  }>;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminStoragePage() {
  const [data, setData] = useState<AdminStorageData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/storage")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load storage metrics.");
        return json as AdminStorageData;
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."));
  }, []);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </Alert>
    );
  }
  if (!data) return <Skeleton className="h-72 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            Storage Management
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Neon Object Storage readiness, uploaded knowledge files, sizes, and indexing states.
          </p>
        </div>
        <Badge variant={data.objectStorageConfigured ? "success" : "warning"}>
          {data.objectStorageConfigured ? "Object Storage Ready" : "Bucket Name Needed"}
        </Badge>
      </div>

      {!data.bucketConfigured && (
        <Alert variant="warning" className="text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            <code>AWS_S3_BUCKET_NAME</code> is not set in <code>.env.local</code>. Add your Neon Object Storage bucket name to enable binary object uploads.
          </span>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Sources", value: data.summary.totalSources },
          { label: "Total Volume", value: formatBytes(data.summary.totalBytes) },
          { label: "Stored in S3", value: data.summary.storedInObjectStorage },
          { label: "Indexed / Failed", value: `${data.summary.indexedCount} / ${data.summary.failedCount}` },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">{item.label}</p>
              <p className="text-2xl font-bold text-[var(--ink)] mt-2 tabular-nums">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {data.sources.length === 0 ? (
        <EmptyState
          icon={HardDrive}
          title="No uploaded files yet"
          description="Knowledge base documents uploaded by tenants will appear here with size and sync status."
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)] uppercase">
                <tr>
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-3">Owner</th>
                  <th className="py-3 px-3">Size</th>
                  <th className="py-3 px-3">Storage</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.sources.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--ink)]">{s.title}</p>
                      <p className="text-[var(--ink-muted)] uppercase">{s.source_type} · {s.folder}</p>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">{s.owner_email || "—"}</td>
                    <td className="py-3 px-3 tabular-nums text-[var(--ink)]">{formatBytes(s.file_size_bytes)}</td>
                    <td className="py-3 px-3">
                      <Badge variant={s.has_storage_object ? "success" : "secondary"}>
                        {s.has_storage_object ? "Neon S3" : "Inline"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={s.status === "indexed" ? "success" : s.status === "failed" ? "destructive" : "warning"}>
                        {s.status} ({s.chunk_count})
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
