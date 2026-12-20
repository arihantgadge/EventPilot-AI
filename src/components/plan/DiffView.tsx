import { formatINR } from "@/lib/format";
import { CATEGORY_LABELS } from "@/lib/types";
import type { PlanDiff } from "@/lib/agents/orchestrator";
import { cn } from "../ui";

export function DiffView({ diff, changes }: { diff: PlanDiff; changes?: string[] }) {
  return (
    <div className="rounded-xl border border-plum-200 bg-plum-50 p-4">
      {changes && <p className="title-4 text-plum-950">Changed: {changes.join("; ")}</p>}
      <p className="body-5 mt-1 text-plum-900 tabular">
        Recommended total {formatINR(diff.totalBefore)} → {formatINR(diff.totalAfter)}{" "}
        <span className={diff.delta > 0 ? "text-bad" : "text-good"}>({diff.delta >= 0 ? "+" : "−"}{formatINR(Math.abs(diff.delta))})</span>
        {diff.conflictsBefore !== diff.conflictsAfter && ` · conflicts ${diff.conflictsBefore} → ${diff.conflictsAfter}`}
      </p>
      {diff.items.length > 0 && (
        <ul className="mt-2 space-y-1">
          {diff.items.map((i) => (
            <li key={i.category} className="caption-2 text-plum-900">
              <strong className="font-semibold">{CATEGORY_LABELS[i.category]}:</strong> {i.before ?? "none"} → {i.after ?? "removed"}{" "}
              <span className={cn("tabular", i.delta > 0 ? "text-bad" : "text-good")}>({i.delta >= 0 ? "+" : "−"}{formatINR(Math.abs(i.delta))})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
