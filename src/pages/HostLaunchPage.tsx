import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { getCurrentPositionAsync } from "../lib/mediaAndGeo";
import { MapPin, Sparkles, ShieldCheck } from "lucide-react";

export default function HostLaunchPage() {
  const navigate = useNavigate();
  const createEvent = useMutation(api.events.createEvent);

  const [name, setName] = useState("Rohan & Kavya's Sangeet");
  const [passcode, setPasscode] = useState("2026");
  const [mode, setMode] = useState<"swipe" | "prompts">("swipe");
  const [activeFunction, setActiveFunction] = useState("Sangeet");
  const [durationHours, setDurationHours] = useState(6);
  const [venueLat, setVenueLat] = useState("17.5326");
  const [venueLng, setVenueLng] = useState("78.1214");
  const [radiusMeters, setRadiusMeters] = useState(500);

  const [locLoading, setLocLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUseCurrentLocation() {
    setError(null);
    setLocLoading(true);
    try {
      const coords = await getCurrentPositionAsync();
      setVenueLat(coords.lat.toFixed(6));
      setVenueLng(coords.lng.toFixed(6));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not get GPS location.");
    } finally {
      setLocLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const latNum = Number(venueLat);
    const lngNum = Number(venueLng);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      setError("Please enter valid numeric venue coordinates.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await createEvent({
        name,
        passcode,
        mode,
        venueLat: latNum,
        venueLng: lngNum,
        radiusMeters: Number(radiusMeters),
        activeFunction,
        durationHours: Number(durationHours),
      });
      navigate(`/e/${res.slug}/host`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create event.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 px-4 py-8">
      <div className="max-w-lg mx-auto space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            Zero-Install Ephemeral Wedding Room
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Create a Live Event Room
          </h1>
          <p className="text-sm text-stone-400">
            Guests scan a QR code, pass a 4-digit PIN + venue geofence, and all data auto-wipes 48 hours after the event ends.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-stone-900 border border-stone-800 rounded-2xl p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-stone-300 mb-1">
              Event / Wedding Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">
                4-Digit Entry PIN
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value.replace(/\D/g, ""))}
                required
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm tracking-widest focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">
                Current Function
              </label>
              <input
                type="text"
                value={activeFunction}
                onChange={(e) => setActiveFunction(e.target.value)}
                placeholder="Haldi / Sangeet / Reception"
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">
                Discovery Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as "swipe" | "prompts")}
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
              >
                <option value="swipe">Swipe Cards</option>
                <option value="prompts">Icebreaker Prompts</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">
                Event Duration (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={96}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-stone-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                Venue Geofence Coordinates
              </span>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locLoading}
                className="text-xs px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 transition"
              >
                {locLoading ? "Detecting..." : "Use My GPS"}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={venueLat}
                onChange={(e) => setVenueLat(e.target.value)}
                placeholder="Latitude"
                className="rounded-xl bg-stone-950 border border-stone-700 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                value={venueLng}
                onChange={(e) => setVenueLng(e.target.value)}
                placeholder="Longitude"
                className="rounded-xl bg-stone-950 border border-stone-700 px-2.5 py-2 text-xs"
              />
              <input
                type="number"
                min={100}
                max={2000}
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                placeholder="Radius (m)"
                className="rounded-xl bg-stone-950 border border-stone-700 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-950/50 border border-rose-800 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-semibold text-sm transition disabled:opacity-50"
          >
            {submitting ? "Creating Room & Scheduling Auto-Wipe..." : "Launch Event Room"}
          </button>

          <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            Schedules automatic deletion of all guests, swipes, chats, and photos 48h after event end.
          </p>
        </form>
      </div>
    </div>
  );
}