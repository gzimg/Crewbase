/**
 * Input checks for alliance visits. Written for Crewbase.
 * Returns the cleaned fields, or a message describing what's wrong.
 */
export function cleanVisit(body: any): { error: string } | { data: Record<string, unknown> } {
  const { name, time, participants, eventType, description, hostRole } = body || {};
  if (typeof name !== "string" || !name.trim() || name.length > 100) return { error: "Give the visit a name (up to 100 characters)" };
  const when = new Date(time);
  if (!time || isNaN(when.getTime())) return { error: "Pick a real date and time" };
  if (Math.abs(when.getTime() - Date.now()) > 5 * 365 * 86400_000) return { error: "Pick a date within 5 years" };
  const data: Record<string, unknown> = { name: name.trim(), time: when };
  if (participants !== undefined) {
    if (!Array.isArray(participants) || participants.length > 100 || participants.some((p: unknown) => !/^\d{1,19}$/.test(String(p))))
      return { error: "Participants must be a list of up to 100 Roblox user IDs" };
    data.participants = Array.from(new Set(participants.map((p: unknown) => String(p)))).map((p) => BigInt(p));
  }
  if (eventType !== undefined) {
    if (typeof eventType !== "string" || eventType.length > 40) return { error: "That event type isn't valid" };
    data.eventType = eventType;
  }
  if (hostRole !== undefined) {
    if (typeof hostRole !== "string" || hostRole.length > 40) return { error: "That host role isn't valid" };
    data.hostRole = hostRole;
  }
  if (description !== undefined && description !== null) {
    if (typeof description !== "string" || description.length > 2000) return { error: "The description can be up to 2000 characters" };
    data.description = description;
  }
  return { data };
}
