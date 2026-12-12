import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { ArrowRight, CheckCircle, Copy, IdentificationCard, ShieldCheck, ClockCounterClockwise } from "@phosphor-icons/react";
import { buttonClass, primaryButtonClass, dangerButtonClass } from "@/components/sitebits";

type Preview = { workspaces: number; roles: number; activitySessions: number; docs: number; ownedWorkspaces: string[]; conflicts: string[] };
type State = {
  username: string | null;
  challenge: { toId: string; toName: string; toDisplay: string | null; toAvatar: string | null; phrase: string; expires: number; verifiedAt: number | null; preview: Preview } | null;
  history: { from: string; fromName: string | null; to: string; toName: string; at: string; viaStaff: boolean }[];
  nextAllowed: string | null;
};

const input = "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-white";
const errorText = (e: any) => e?.response?.data?.error || "Something went wrong";

/** Step-by-step: move your Crewbase account to a different Roblox account. */
export default function AccountTransfer() {
  const [s, setS] = useState<State | null>(null);
  const [username, setUsername] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get("/api/me/transfer").then((r) => setS(r.data)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const call = async (body: any, success?: string) => {
    setBusy(true);
    try {
      const r = await axios.post("/api/me/transfer", body);
      if (success) toast.success(success);
      return r.data;
    } catch (e) {
      toast.error(errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!s) return <p className="text-sm text-zinc-500">Loading…</p>;
  const c = s.challenge;
  const step = !c ? 1 : !c.verifiedAt ? 2 : 3;

  const Steps = () => (
    <ol className="mb-5 flex flex-wrap items-center gap-2 text-xs" aria-label="Progress">
      {["Choose account", "Prove it’s yours", "Confirm"].map((label, i) => (
        <li key={label} className="flex items-center gap-2">
          <span className={`flex h-6 w-6 items-center justify-center rounded-full font-semibold ${step > i + 1 ? "bg-emerald-500 text-white" : step === i + 1 ? "bg-[#F28C28] text-zinc-900" : "bg-zinc-200 text-zinc-500 dark:bg-zinc-700"}`}>{step > i + 1 ? "✓" : i + 1}</span>
          <span className={step === i + 1 ? "font-medium text-zinc-900 dark:text-white" : "text-zinc-500"}>{label}</span>
          {i < 2 && <ArrowRight size={12} className="text-zinc-400" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );

  return (
    <div>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        Got a new Roblox account? Move your Crewbase account to it. Your workspaces, roles, activity, sessions, docs, HR and Team
        records, Discord link, Staff Passport and badges all come with you, and your login moves to the new account.
      </p>

      {s.nextAllowed ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          You moved accounts recently. You can move again on {new Date(s.nextAllowed).toDateString()}. Lost access? Ask Crewbase staff through Report a problem.
        </p>
      ) : (
        <div className="mt-5 rounded-xl border border-zinc-200 p-5 dark:border-zinc-700">
          <Steps />

          {step === 1 && (
            <div className="space-y-3">
              <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                New Roblox username
                <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} placeholder="e.g. MyNewAccount" autoComplete="off" className={`${input} mt-1`} />
              </label>
              <button disabled={busy || username.trim().length < 3} onClick={async () => { if (await call({ step: "start", username })) load(); }} className={primaryButtonClass}>
                Continue
              </button>
            </div>
          )}

          {c && (
            <div className="mb-4 flex items-center gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900/60">
              <img src={c.toAvatar || "/default-avatar.jpg"} alt="" className="h-11 w-11 rounded-full bg-zinc-200 object-cover dark:bg-zinc-700" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-zinc-500">Moving to</p>
                <p className="font-semibold text-zinc-900 dark:text-white">{c.toDisplay && c.toDisplay !== c.toName ? `${c.toDisplay} (@${c.toName})` : c.toName}</p>
              </div>
              <button onClick={async () => { await axios.delete("/api/me/transfer").catch(() => {}); setUsername(""); load(); }} className={buttonClass}>Start over</button>
            </div>
          )}

          {step === 2 && c && (
            <div className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <p>
                To prove the new account is yours, log in to it on Roblox and paste this phrase anywhere in its profile <strong>About</strong> section. You can remove it once you’re done.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-zinc-900 px-3 py-2 font-mono text-sm text-white dark:bg-black">{c.phrase}</code>
                <button onClick={() => { navigator.clipboard?.writeText(c.phrase); toast.success("Copied"); }} className={buttonClass}><Copy size={16} aria-hidden="true" /> Copy</button>
              </div>
              <a href={`https://www.roblox.com/users/${c.toId}/profile`} target="_blank" rel="noopener noreferrer" className="inline-block underline">Open that Roblox profile</a>
              <div>
                <button disabled={busy} onClick={async () => { if (await call({ step: "verify" }, "Verified! That account is yours.")) load(); }} className={primaryButtonClass}>
                  <ShieldCheck size={16} aria-hidden="true" /> I’ve added it, check now
                </button>
              </div>
              <p className="text-xs text-zinc-500">This request expires {new Date(c.expires).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.</p>
            </div>
          )}

          {step === 3 && c && (
            <div className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
              <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400"><CheckCircle size={18} weight="fill" aria-hidden="true" /> Verified. That account is yours.</p>
              <div>
                <p className="font-medium text-zinc-900 dark:text-white">What moves with you</p>
                <ul className="mt-2 grid gap-2 sm:grid-cols-4">
                  {[[c.preview.workspaces, "workspaces"], [c.preview.roles, "roles"], [c.preview.activitySessions, "activity sessions"], [c.preview.docs, "docs"]].map(([n, l]) => (
                    <li key={l as string} className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-900/60"><span className="block text-lg font-bold text-zinc-900 dark:text-white">{n as number}</span><span className="text-xs text-zinc-500">{l as string}</span></li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-zinc-500">Plus HR and Team records, your Discord link, Staff Passport, badges and login.{c.preview.ownedWorkspaces.length ? ` You’ll stay owner of ${c.preview.ownedWorkspaces.join(", ")}.` : ""}</p>
              </div>
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-medium">Before you confirm</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                  <li>Your Crewbase roles follow Roblox group ranks. Ask your groups to rank the new account, or the next sync may change your roles.</li>
                  <li>Your Roblox game will see the new account, so activity tracking starts counting it from now on.</li>
                  <li>From now on, log in with the new Roblox account. Your password stays the same.</li>
                  <li>Workspace admins are told about the change. You can’t move again for 30 days.</li>
                </ul>
              </div>
              <label className="block font-medium text-zinc-800 dark:text-zinc-200">
                Type your current username, <strong>{s.username}</strong>, to confirm
                <input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" className={`${input} mt-1`} />
              </label>
              <button
                disabled={busy || confirmName.trim().toLowerCase() !== String(s.username || "").toLowerCase()}
                onClick={async () => {
                  const r = await call({ step: "confirm", confirmUsername: confirmName });
                  if (r) {
                    toast.success(`Done! You’re now ${r.username}.`);
                    setTimeout(() => window.location.assign("/account"), 1200);
                  }
                }}
                className={dangerButtonClass}
              >
                {busy ? "Moving your account…" : "Move my account"}
              </button>
            </div>
          )}
        </div>
      )}

      {s.history.length > 0 && (
        <div className="mt-5">
          <p className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-white"><ClockCounterClockwise size={16} aria-hidden="true" /> Account history</p>
          <ul className="mt-2 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
            {s.history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1">
                <IdentificationCard size={14} aria-hidden="true" /> {h.fromName || h.from} → <strong className="text-zinc-800 dark:text-zinc-200">{h.toName}</strong>
                <span className="text-xs text-zinc-500">· {new Date(h.at).toLocaleDateString()}{h.viaStaff ? " · moved by Crewbase staff" : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
