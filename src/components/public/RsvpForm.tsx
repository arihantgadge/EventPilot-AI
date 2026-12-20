"use client";

import { useState } from "react";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { Button, cn, Field, Input, Select } from "../ui";
import { api } from "../ui/client";

export function RsvpForm({ token, initial }: { token: string; initial: { rsvp: string; plusOnes: number; dietary: string } }) {
  const [rsvp, setRsvp] = useState(initial.rsvp === "pending" ? "" : initial.rsvp);
  const [plusOnes, setPlusOnes] = useState(initial.plusOnes);
  const [dietary, setDietary] = useState(initial.dietary === "mixed" ? "veg" : initial.dietary);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rsvp) { setError("Choose whether you can come."); return; }
    setState("busy"); setError(null);
    try { await api(`/api/rsvp/${token}`, { method: "POST", json: { rsvp, plusOnes, dietary } }); setState("done"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save your reply."); setState("error"); }
  };
  if (state === "done") return <p className="flex items-center gap-2 rounded-xl bg-good-bg px-4 py-3 body-5 text-good"><CheckCircle size={20} weight="fill" /> Thank you. Your reply was sent to the host.</p>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <div role="radiogroup" aria-label="Will you attend?" className="grid grid-cols-3 gap-2">
        {[["yes", "Joyfully yes"], ["maybe", "Maybe"], ["no", "Can't make it"]].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={rsvp === v} onClick={() => setRsvp(v)} className={cn("rounded-xl border px-3 py-3 title-4 transition-colors duration-300 ease-expo", rsvp === v ? "border-plum-700 bg-plum-800 text-ivory-50" : "border-line bg-white text-plum-900 hover:bg-plum-50")}>{l}</button>
        ))}
      </div>
      {rsvp === "yes" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bringing guests" htmlFor="plus"><Input id="plus" type="number" min={0} max={5} value={plusOnes} onChange={(e) => setPlusOnes(Math.max(0, Math.min(5, Number(e.target.value))))} /></Field>
          <Field label="Food preference" htmlFor="diet"><Select id="diet" value={dietary} onChange={(e) => setDietary(e.target.value)}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="vegan">Vegan</option><option value="non_veg">Non vegetarian</option></Select></Field>
        </div>
      )}
      {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
      <Button type="submit" className="w-full" loading={state === "busy"}>Send reply</Button>
    </form>
  );
}
