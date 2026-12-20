"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatINR, formatINRShort } from "@/lib/format";

// Validated with the dataviz palette checker on the ivory surface (#fffdf9): both slots pass every check.
const SERIES_1 = "#7d4e96"; // plum
const SERIES_2 = "#c98300"; // marigold
const GRID = "#e9dfcb";
const AXIS = "#675d6d";

function TableToggle({ children, table }: { children: React.ReactNode; table: React.ReactNode }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button onClick={() => setShowTable((s) => !s)} className="rounded-lg px-2 py-1 caption-4 text-plum-700 hover:bg-plum-100" aria-pressed={showTable}>{showTable ? "Show chart" : "Show table"}</button>
      </div>
      {showTable ? table : children}
    </div>
  );
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-ivory-50 px-3 py-2 shadow-lg">
      <p className="title-5 mb-1 text-plum-950">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 caption-2 text-plum-900"><span className="size-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden="true" />{p.name}: <span className="tabular">{formatINR(p.value)}</span></p>
      ))}
    </div>
  );
}

export function AllocationChart({ rows }: { rows: { label: string; allocated: number; planned: number }[] }) {
  return (
    <TableToggle table={
      <table className="w-full text-left caption-2">
        <thead><tr className="caption-3 text-muted"><th className="py-1">Category</th><th className="py-1 text-right">Allocated</th><th className="py-1 text-right">Planned</th><th className="py-1 text-right">Difference</th></tr></thead>
        <tbody className="divide-y divide-line tabular">{rows.map((r) => <tr key={r.label}><td className="py-1">{r.label}</td><td className="py-1 text-right">{formatINR(r.allocated)}</td><td className="py-1 text-right">{formatINR(r.planned)}</td><td className={`py-1 text-right ${r.planned > r.allocated ? "text-bad" : "text-good"}`}>{r.planned - r.allocated >= 0 ? "+" : "−"}{formatINR(Math.abs(r.planned - r.allocated))}</td></tr>)}</tbody>
      </table>
    }>
      <div className="h-72 w-full" role="img" aria-label="Allocated versus planned spend per category">
        <ResponsiveContainer>
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" tickFormatter={formatINRShort} tick={{ fill: AXIS, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis type="category" dataKey="label" width={110} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(125,78,150,0.06)" }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: AXIS }} />
            <Bar dataKey="allocated" name="Allocated" fill={SERIES_1} radius={[0, 4, 4, 0]} />
            <Bar dataKey="planned" name="Planned" fill={SERIES_2} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </TableToggle>
  );
}

export function VersionChart({ points, budget }: { points: { label: string; total: number }[]; budget: number }) {
  return (
    <TableToggle table={
      <table className="w-full text-left caption-2"><thead><tr className="caption-3 text-muted"><th className="py-1">Version</th><th className="py-1 text-right">Recommended total</th></tr></thead>
        <tbody className="divide-y divide-line tabular">{points.map((p) => <tr key={p.label}><td className="py-1">{p.label}</td><td className="py-1 text-right">{formatINR(p.total)}</td></tr>)}</tbody></table>
    }>
      <div className="h-56 w-full" role="img" aria-label="Recommended total per plan version compared with budget">
        <ResponsiveContainer>
          <LineChart data={points} margin={{ left: 8, right: 24, top: 12, bottom: 4 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tickFormatter={formatINRShort} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} width={56} domain={[0, (max: number) => Math.max(max, budget) * 1.1]} />
            <Tooltip content={<ChartTooltip />} />
            <ReferenceLine y={budget} stroke={AXIS} strokeDasharray="4 4" label={{ value: `Budget ${formatINRShort(budget)}`, position: "insideTopRight", fill: AXIS, fontSize: 12 }} />
            <Line type="monotone" dataKey="total" name="Recommended total" stroke={SERIES_1} strokeWidth={2} dot={{ r: 4, fill: SERIES_1, stroke: "#fffdf9", strokeWidth: 2 }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </TableToggle>
  );
}
