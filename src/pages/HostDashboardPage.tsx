import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { QRCodeSVG } from "qrcode.react";
import { ShieldAlert, Users, QrCode, ArrowLeft, CheckCircle2, Ban } from "lucide-react";

const FUNCTIONS = ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"];

export default function HostDashboardPage() {
  const { eventSlug = "" } = useParams();
  const [pinInput, setPinInput] = useState("");
  const [submittedPin, setSubmittedPin] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Verify host PIN against the event to fetch eventId
  const gateCheck = useQuery(
    api.events.verifyEntryGate,
    submittedPin ? { slug: eventSlug, passcode: submittedPin } : "skip"
  );

  const eventId = gateCheck?.allowed ? gateCheck.eventId : undefined;

  const overview = useQuery(
    api.chatAndHost.getHostOverview,
    eventId ? { eventId } : "skip"
  );

  const setActiveFunction = useMutation(api.chatAndHost.setActiveFunction);
  const setGuestBanStatus = useMutation(api.chatAndHost.setGuestBanStatus);

  const guestUrl = `${window.location.origin}/e/${eventSlug}`;

  async function handleCopyLink() {
    await navigator.clipboard.writeText(guestUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 px-4 py-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="text-xs text-stone-400 hover:text-amber-300 flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            New Event
          </Link>
          <span className="text-xs font-mono text-stone-500">
            /{eventSlug}
          </span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <QrCode className="w-6 h-6 text-amber-400" />
          Host QR & Moderation Dashboard
        </h1>

        {/* Unlock Host Dashboard with the 4-digit Event PIN */}
        {!eventId && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedPin(pinInput.trim());
            }}
            className="bg-stone-900 border border-stone-800 rounded-2xl p-5 space-y-3"
          >
            <p className="text-sm text-stone-300">
              Enter the 4-digit Event PIN to unlock QR generation, live guest stats, and moderation controls.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                placeholder="4-digit PIN"
                required
                className="flex-1 rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm tracking-widest"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 font-semibold text-sm"
              >
                Unlock
              </button>
            </div>
            {gateCheck && !gateCheck.allowed && (
              <p className="text-xs text-rose-400">{gateCheck.reason}</p>
            )}
          </form>
        )}

        {/* Unlocked Host Panel */}
        {overview && (
          <div className="space-y-6">
            {/* QR Code Card */}
            <div className="bg-stone-900 border border-stone-800 rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-6">
              <div className="bg-white p-3 rounded-xl shrink-0">
                <QRCodeSVG value={guestUrl} size={140} />
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <h2 className="text-lg font-bold">{overview.event.name}</h2>
                <p className="text-xs text-stone-400">
                  PIN: <span className="text-amber-300 font-mono font-bold">{overview.event.passcode}</span>{" "}
                  • Radius: {overview.event.radiusMeters}m
                </p>
                <p className="text-xs text-stone-400 break-all">{guestUrl}</p>
                <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
                  <button
                    onClick={handleCopyLink}
                    className="text-xs px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200"
                  >
                    {copied ? "Copied!" : "Copy Guest Link"}
                  </button>
                  <Link
                    to={`/e/${eventSlug}`}
                    className="text-xs px-3 py-1.5 rounded-lg bg-amber-400 text-stone-950 font-semibold"
                  >
                    Open Guest View
                  </Link>
                </div>
              </div>
            </div>

            {/* Stats + Function Switcher */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-4">
                <div className="text-xs text-stone-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  Active Guests
                </div>
                <div className="text-2xl font-bold mt-1">
                  {overview.activeGuestCount}
                </div>
                <div className="text-[11px] text-stone-500">
                  {overview.totalGuestCount} total joined
                </div>
              </div>

              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-4">
                <div className="text-xs text-stone-400 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                  Safety Reports
                </div>
                <div className="text-2xl font-bold mt-1">
                  {overview.reports.length}
                </div>
                <div className="text-[11px] text-stone-500">
                  Auto-wipes 48h post-event
                </div>
              </div>
            </div>

            {/* Active Function Switcher */}
            <div className="bg-stone-900 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-medium text-stone-300">
                Active Function: <span className="text-amber-300">{overview.event.activeFunction}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {FUNCTIONS.map((fn) => {
                  const active = overview.event.activeFunction === fn;
                  return (
                    <button
                      key={fn}
                      onClick={() => setActiveFunction({ eventId: overview.event._id, activeFunction: fn })}
                      className={`text-xs px-3 py-1.5 rounded-full border transition ${
                        active
                          ? "bg-amber-400 text-stone-950 border-amber-400 font-semibold"
                          : "bg-stone-950 text-stone-300 border-stone-700 hover:border-stone-500"
                      }`}
                    >
                      {fn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Safety Reports & Moderation */}
            <div className="bg-stone-900 border border-stone-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold">Moderation Queue</h3>
              {overview.reports.length === 0 ? (
                <p className="text-xs text-stone-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  No reports yet. Everything looks clean.
                </p>
              ) : (
                <div className="space-y-2">
                  {overview.reports.map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between bg-stone-950 border border-stone-800 rounded-xl p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-stone-200">
                          {r.reportedGuestName}{" "}
                          {r.isBanned && (
                            <span className="text-rose-400">(Banned)</span>
                          )}
                        </div>
                        <div className="text-stone-400">{r.reason}</div>
                      </div>
                      <button
                        onClick={() =>
                          setGuestBanStatus({
                            guestId: r.reportedGuestId,
                            isBanned: !r.isBanned,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-medium ${
                          r.isBanned
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {r.isBanned ? "Unban" : "Ban"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}