import { addDays, at, minutesOf, timeOf } from "../dates";
import { formatTime } from "../format";
import { getListing } from "../repo/catalog";
import type { EventRequirements, PlanPackage, ScheduleConflict, ScheduleTask } from "../types";
import type { AgentContext } from "./context";

const PROGRAM: Record<string, [string, number][]> = {
  farewell: [["Welcome and lamp lighting", 0.07], ["Memories slideshow and speeches", 0.22], ["Performances and awards", 0.23], ["Dinner", 0.25], ["DJ and dance", 0.2], ["Group photo and closing", 0.03]],
  college_fest: [["Opening", 0.08], ["Competitions", 0.4], ["Dinner break", 0.17], ["Headline performance", 0.3], ["Closing", 0.05]],
  wedding: [["Baraat and welcome", 0.15], ["Ceremony", 0.35], ["Dinner", 0.3], ["Family photos", 0.15], ["Send off", 0.05]],
  corporate: [["Registration", 0.1], ["Keynote", 0.2], ["Sessions", 0.35], ["Networking dinner", 0.3], ["Closing", 0.05]],
  conference: [["Registration", 0.1], ["Keynote", 0.15], ["Talks", 0.45], ["Lunch", 0.2], ["Panel and closing", 0.1]],
  default: [["Guest arrival and welcome", 0.12], ["Main program", 0.35], ["Dinner", 0.3], ["Music and mingling", 0.2], ["Closing", 0.03]],
};

interface VenueAttrs { access_hours_before?: number; curfew?: string; indoor?: boolean }

export interface ScheduleResult {
  tasks: ScheduleTask[];
  conflicts: ScheduleConflict[];
}

/** Builds preparation, setup, run of show and teardown, then checks venue rules and timing constraints. */
export function buildSchedule(req: EventRequirements, pkg: PlanPackage | undefined): ScheduleResult {
  const tasks: ScheduleTask[] = [];
  const conflicts: ScheduleConflict[] = [];
  const start = at(req.date, req.startTime);
  const end = at(req.date, req.startTime, req.durationHours);
  const item = (cat: string) => pkg?.items.find((i) => i.category === cat);

  const venue = item("venue");
  const venueAttrs = (venue ? getListing(venue.components[0].listingId)?.attributes : {}) as VenueAttrs;
  const access = venueAttrs.access_hours_before ?? 4;

  // Preparation milestones
  const prep: [number, string, string][] = [
    [-14, "Confirm bookings and pay advances", "Organizer"],
    [-7, "Send digital invitations and open RSVP", "Organizer"],
    [-3, "Share final headcount with caterer", "Organizer"],
    [-1, "Reconfirm arrival times with every vendor", "Organizer"],
  ];
  for (const [d, title, owner] of prep) {
    const day = addDays(req.date, d);
    tasks.push({ title, phase: "preparation", startsAt: `${day}T10:00`, endsAt: `${day}T11:00`, owner, vendorId: null, conflict: null });
  }

  // Event day setup, working back from the start time
  const setups: { cat: string; title: string; hoursBefore: number; duration: number }[] = [];
  const decor = item("decoration");
  if (decor) {
    const setupHours = Number(getListing(decor.components[0].listingId)?.attributes.setup_hours ?? 3);
    setups.push({ cat: "decoration", title: "Decoration setup", hoursBefore: setupHours + 0.5, duration: setupHours });
  }
  if (item("lighting")) setups.push({ cat: "lighting", title: "Lighting rig and focus", hoursBefore: 2.5, duration: 1.25 });
  if (item("furniture")) setups.push({ cat: "furniture", title: "Furniture delivery and layout", hoursBefore: 3.5, duration: 1.5 });
  if (item("sound")) setups.push({ cat: "sound", title: "Sound setup and sound check", hoursBefore: 2, duration: 1.25 });
  if (item("av")) setups.push({ cat: "av", title: "Projector setup and slideshow test", hoursBefore: 1.5, duration: 0.75 });
  if (item("catering")) setups.push({ cat: "catering", title: "Catering counters and food arrival", hoursBefore: 1.5, duration: 1.25 });
  if (item("photography")) setups.push({ cat: "photography", title: "Photographer briefing", hoursBefore: 0.5, duration: 0.5 });

  if (venue) {
    tasks.push({ title: `Venue access opens at ${venue.vendorName}`, phase: "setup", startsAt: at(req.date, req.startTime, -access), endsAt: at(req.date, req.startTime, -access + 0.25), owner: venue.vendorName, vendorId: venue.vendorId, conflict: null });
  }
  for (const s of setups) {
    const opt = item(s.cat)!;
    const task: ScheduleTask = { title: s.title, phase: "setup", startsAt: at(req.date, req.startTime, -s.hoursBefore), endsAt: at(req.date, req.startTime, -s.hoursBefore + s.duration), owner: opt.vendorName, vendorId: opt.vendorId, conflict: null };
    if (venue && s.hoursBefore > access) {
      task.conflict = `Needs ${s.hoursBefore} h before start, venue opens ${access} h before`;
      conflicts.push({
        severity: "high",
        title: `${s.title} cannot start before the venue opens`,
        detail: `${opt.vendorName} needs to begin at ${formatTime(timeOf(task.startsAt))}, but ${venue.vendorName} allows access only from ${formatTime(timeOf(at(req.date, req.startTime, -access)))}.`,
        resolution: `Ask ${venue.vendorName} for early access of ${Math.ceil(s.hoursBefore - access)} extra hour(s), or ask ${opt.vendorName} for a faster crew.`,
      });
    }
    tasks.push(task);
  }

  // Resource overlap: two setups owned by the same vendor at the same time
  const setupTasks = tasks.filter((t) => t.phase === "setup" && t.vendorId);
  for (let i = 0; i < setupTasks.length; i++) {
    for (let j = i + 1; j < setupTasks.length; j++) {
      const a = setupTasks[i], b = setupTasks[j];
      if (a.vendorId === b.vendorId && minutesOf(a.startsAt) < minutesOf(b.endsAt) && minutesOf(b.startsAt) < minutesOf(a.endsAt) && !a.title.startsWith("Venue")) {
        conflicts.push({ severity: "low", title: `${a.owner} has overlapping setup tasks`, detail: `"${a.title}" and "${b.title}" overlap.`, resolution: `Confirm ${a.owner} sends two crews or stagger the tasks.` });
      }
    }
  }

  // Run of show
  const program = PROGRAM[req.eventType] ?? PROGRAM.default;
  let cursor = 0;
  let dinnerStart: string | null = null;
  for (const [title, share] of program) {
    const s = at(req.date, req.startTime, cursor * req.durationHours);
    cursor += share;
    const e = at(req.date, req.startTime, cursor * req.durationHours);
    if (/dinner|lunch/i.test(title)) dinnerStart = s;
    const owner = /dinner|lunch/i.test(title) ? item("catering")?.vendorName ?? "Organizer" : /dj|music|performance/i.test(title) ? item("sound")?.vendorName ?? "Organizer" : "Organizer";
    tasks.push({ title, phase: "program", startsAt: s, endsAt: e, owner, vendorId: null, conflict: null });
  }

  // Teardown
  tasks.push({ title: "Teardown and vendor pickup", phase: "teardown", startsAt: end, endsAt: at(req.date, req.startTime, req.durationHours + 1.5), owner: "All vendors", vendorId: null, conflict: null });
  tasks.push({ title: "Return rental equipment and collect deposits", phase: "teardown", startsAt: `${addDays(req.date, 1)}T11:00`, endsAt: `${addDays(req.date, 1)}T12:00`, owner: "Organizer", vendorId: null, conflict: null });

  // Venue curfew and outdoor amplified sound rule
  if (venue && venueAttrs.curfew) {
    const curfew = at(req.date, venueAttrs.curfew);
    if (minutesOf(end) > minutesOf(curfew)) {
      const overrun = (minutesOf(end) - minutesOf(curfew)) / 60;
      conflicts.push({
        severity: "high",
        title: `Event runs past the ${formatTime(venueAttrs.curfew)} curfew`,
        detail: `${venue.vendorName} requires music and guests to wrap up by ${formatTime(venueAttrs.curfew)}${venueAttrs.indoor ? "" : " (amplified sound in open venues must stop at 10 PM under noise rules)"}. Your event ends at ${formatTime(timeOf(end))}.`,
        resolution: `Start ${overrun % 1 === 0 ? overrun : overrun.toFixed(1)} hour(s) earlier at ${formatTime(timeOf(at(req.date, req.startTime, -overrun)))} or shorten the program.`,
      });
      const last = tasks.filter((t) => t.phase === "program").at(-1);
      if (last) last.conflict = `Ends after ${venueAttrs.curfew} curfew`;
    }
  }

  // Late dinner check
  if (dinnerStart && minutesOf(dinnerStart) > minutesOf(at(req.date, "21:30"))) {
    conflicts.push({ severity: "medium", title: "Dinner starts late", detail: `Dinner is scheduled at ${formatTime(timeOf(dinnerStart))}. Guests may leave early or snack heavily.`, resolution: "Move dinner before speeches or start the event earlier." });
  }

  return { tasks: tasks.sort((a, b) => minutesOf(a.startsAt) - minutesOf(b.startsAt)), conflicts };
}

export async function runSchedulingAgent(req: EventRequirements, pkg: PlanPackage | undefined, ctx: AgentContext): Promise<ScheduleResult> {
  ctx.log("scheduling", "start", `Building the timeline for ${req.date} starting ${formatTime(req.startTime)}`);
  await ctx.pause();
  const result = buildSchedule(req, pkg);
  ctx.log("scheduling", result.conflicts.some((c) => c.severity === "high") ? "warning" : "result",
    `${result.tasks.length} tasks scheduled, ${result.conflicts.length} conflict${result.conflicts.length === 1 ? "" : "s"} detected`,
    { conflicts: result.conflicts });
  if (result.conflicts.length) ctx.memory.set("schedule.conflicts", result.conflicts.map((c) => c.title), "scheduling");
  return result;
}
