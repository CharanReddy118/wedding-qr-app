import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { compressImageToWebp, getCurrentPositionAsync } from "../lib/mediaAndGeo";
import {
  formatWatermarkText,
  loadGuestSession,
  saveGuestSession,
} from "../lib/privacy";
import { EyeOff, Flag, Heart, ShieldCheck, X } from "lucide-react";

type Step = "gate" | "onboard" | "deck";

export default function GuestRoomPage() {
  const { eventSlug = "" } = useParams();

  // Persisted guest session for this event tab
  const [guestId, setGuestId] = useState<Id<"guests"> | null>(null);
  const [guestName, setGuestName] = useState("");
  const [eventId, setEventId] = useState<Id<"events"> | null>(null);
  const [eventName, setEventName] = useState("");
  const [step, setStep] = useState<Step>("gate");

  // Privacy toggles
  const [familyRadar, setFamilyRadar] = useState(false);
  const [isBlurred, setIsBlurred] = useState(false);

  // Gate state
  const [pin, setPin] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(
    undefined
  );
  const [gateRequested, setGateRequested] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  // Onboarding state
  const [name, setName] = useState("");
  const [birthYear, setBirthYear] = useState("2002");
  const [side, setSide] = useState<
    "Bride Side" | "Groom Side" | "Friend / Plus One"
  >("Bride Side");
  const [connectionTag, setConnectionTag] = useState("College Crew");
  const [promptAnswer, setPromptAnswer] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Match banner feedback
  const [matchNotice, setMatchNotice] = useState<string | null>(null);

  // Convex hooks
  const gateResult = useQuery(
    api.events.verifyEntryGate,
    gateRequested
      ? {
          slug: eventSlug,
          passcode: pin,
          guestLat: coords?.lat,
          guestLng: coords?.lng,
        }
      : "skip"
  );

  const feed = useQuery(
    api.matchmaking.getDiscoveryFeed,
    eventId && guestId ? { eventId, viewerGuestId: guestId } : "skip"
  );

  const generateUploadUrl = useMutation(api.matchmaking.generatePhotoUploadUrl);
  const joinEventGuest = useMutation(api.matchmaking.joinEventGuest);
  const recordSwipe = useMutation(api.matchmaking.recordSwipe);
  const reportGuest = useMutation(api.matchmaking.reportGuest);

  // Restore saved session if present
  useEffect(() => {
    if (!eventSlug) return;
    const saved = loadGuestSession(eventSlug);
    if (saved) {
      setEventId(saved.eventId as Id<"events">);
      setGuestId(saved.guestId as Id<"guests">);
      setGuestName(saved.guestName);
      setStep("deck");
    }
  }, [eventSlug]);

  // React to geofence/PIN verification query result
  useEffect(() => {
    if (!gateRequested || gateResult === undefined) return;
    if (gateResult.allowed && gateResult.eventId && gateResult.name) {
      setEventId(gateResult.eventId);
      setEventName(gateResult.name);
      setGateError(null);
      setStep("onboard");
    } else if (!gateResult.allowed) {
      setGateError(gateResult.reason ?? "Entry denied.");
      setGateRequested(false);
    }
  }, [gateRequested, gateResult]);

  // Blur photos when tab loses focus or switches apps
  useEffect(() => {
    const handleVisibility = () => setIsBlurred(document.hidden);
    const handleBlur = () => setIsBlurred(true);
    const handleFocus = () => setIsBlurred(false);

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  async function handleVerifyGate(e: React.FormEvent) {
    e.preventDefault();
    setGateError(null);
    if (!/^\d{4}$/.test(pin)) {
      setGateError("Enter the 4-digit event PIN.");
      return;
    }
    try {
      const loc = await getCurrentPositionAsync();
      setCoords({ lat: loc.lat, lng: loc.lng });
      setGateRequested(true);
    } catch (err) {
      setGateError(
        err instanceof Error ? err.message : "Could not verify venue location."
      );
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    if (!eventId) return;
    if (!photoFile) {
      setJoinError("Please upload a selfie to join the room.");
      return;
    }

    setJoining(true);
    try {
      // Compress selfie client-side to WebP before uploading
      const webpBlob = await compressImageToWebp(photoFile);
      const uploadUrl = await generateUploadUrl({});
      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": "image/webp" },
        body: webpBlob,
      });
      if (!uploadRes.ok) {
        throw new Error("Photo upload failed.");
      }
      const { storageId } = (await uploadRes.json()) as {
        storageId: Id<"_storage">;
      };

      const res = await joinEventGuest({
        eventId,
        name,
        birthYear: Number(birthYear),
        side,
        connectionTag,
        promptAnswer,
        photoStorageId: storageId,
        instagramHandle: instagramHandle || undefined,
        consentVersion: "v1-18plus",
      });

      setGuestId(res.guestId);
      setGuestName(name.trim());
      saveGuestSession({
        eventId,
        slug: eventSlug,
        guestId: res.guestId,
        guestName: name.trim(),
      });
      setStep("deck");
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Failed to join room.");
    } finally {
      setJoining(false);
    }
  }

  async function handleSwipe(
    toGuestId: Id<"guests">,
    direction: "like" | "pass",
    targetName: string
  ) {
    if (!eventId || !guestId) return;
    setMatchNotice(null);
    const res = await recordSwipe({
      eventId,
      fromGuestId: guestId,
      toGuestId,
      direction,
    });
    if (res.matched) {
      setMatchNotice(`It's a match with ${targetName}! Open Matches to chat.`);
    }
  }

  async function handleReport(reportedGuestId: Id<"guests">) {
    if (!eventId || !guestId) return;
    const reason = window.prompt("Reason for report (e.g., Wrong age, Spam):");
    if (!reason) return;
    await reportGuest({
      eventId,
      reporterId: guestId,
      reportedGuestId,
      reason,
    });
    alert("Report sent to the host for review.");
  }

  // Discreet Mode ("Family Radar" Boss Key)
  if (familyRadar) {
    return (
      <div className="min-h-screen bg-amber-50 text-stone-900 p-6">
        <div className="max-w-md mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Wedding Schedule & Menu</h1>
            <button
              onClick={() => setFamilyRadar(false)}
              className="text-xs px-3 py-1 rounded border border-stone-400"
            >
              Back
            </button>
          </div>
          <ul className="space-y-2 text-sm border-t pt-3">
            <li>7:00 PM — Welcome Drinks & Chaat Counter</li>
            <li>8:00 PM — Sangeet Performances & DJ</li>
            <li>9:30 PM — Main Dinner Buffet (South & North Indian)</li>
            <li>11:00 PM — Dessert Bar & Gulab Jamun</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 px-4 py-6">
      <div className="max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">
              {eventName || `Event: ${eventSlug}`}
            </h1>
            {step === "deck" && (
              <Link
                to={`/e/${eventSlug}/matches`}
                className="text-xs text-amber-400 underline"
              >
                Open Matches & Chat
              </Link>
            )}
          </div>
          <button
            onClick={() => setFamilyRadar(true)}
            title="Family Radar Discreet Mode"
            className="text-xs px-2.5 py-1.5 rounded-lg bg-stone-800 border border-stone-700 flex items-center gap-1"
          >
            <EyeOff className="w-3.5 h-3.5" />
            Menu
          </button>
        </div>

        {/* Step 1: PIN + Geofence Gate */}
        {step === "gate" && (
          <form
            onSubmit={handleVerifyGate}
            className="bg-stone-900 border border-stone-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-semibold">Venue Entry Gate</h2>
            <p className="text-xs text-stone-400">
              Enter the 4-digit PIN under the QR code and allow location access
              to confirm you are at the venue.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="4-digit PIN"
              required
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm tracking-widest"
            />
            {gateError && <p className="text-xs text-rose-400">{gateError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-amber-400 text-stone-950 font-semibold text-sm"
            >
              Verify Venue & Enter
            </button>
          </form>
        )}

        {/* Step 2: 18+ Onboarding */}
        {step === "onboard" && (
          <form
            onSubmit={handleJoin}
            className="bg-stone-900 border border-stone-800 rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Create Your Event Card (18+)
            </h2>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="First name"
              required
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="Birth year (e.g. 2002)"
                required
                className="rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
              />
              <select
                value={side}
                onChange={(e) =>
                  setSide(
                    e.target.value as
                      | "Bride Side"
                      | "Groom Side"
                      | "Friend / Plus One"
                  )
                }
                className="rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
              >
                <option value="Bride Side">Bride Side</option>
                <option value="Groom Side">Groom Side</option>
                <option value="Friend / Plus One">Friend / Plus One</option>
              </select>
            </div>
            <input
              type="text"
              value={connectionTag}
              onChange={(e) => setConnectionTag(e.target.value)}
              placeholder="How you know the couple"
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={promptAnswer}
              onChange={(e) => setPromptAnswer(e.target.value)}
              placeholder="Best song to drag me to the dance floor..."
              required
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
              placeholder="Instagram (hidden until mutual reveal)"
              className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3 py-2 text-sm"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              required
              className="w-full text-xs text-stone-300"
            />
            {joinError && <p className="text-xs text-rose-400">{joinError}</p>}
            <button
              type="submit"
              disabled={joining}
              className="w-full py-2.5 rounded-xl bg-amber-400 text-stone-950 font-semibold text-sm disabled:opacity-50"
            >
              {joining ? "Compressing & Joining..." : "Enter Discovery Room"}
            </button>
          </form>
        )}

        {/* Step 3: Discovery Deck */}
        {step === "deck" && (
          <div className="space-y-4">
            {matchNotice && (
              <div className="p-3 rounded-xl bg-emerald-950 border border-emerald-700 text-emerald-200 text-xs">
                {matchNotice}
              </div>
            )}

            {feed === undefined && (
              <p className="text-sm text-stone-400">Loading guests...</p>
            )}

            {feed && feed.length === 0 && (
              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 text-center text-sm text-stone-400">
                No more guests to show right now. Check back as more people scan
                the QR code!
              </div>
            )}

            {feed && feed.length > 0 && (() => {
              const card = feed[0];
              return (
                <div className="bg-stone-900 border border-stone-800 rounded-2xl overflow-hidden space-y-3 p-4">
                  <div className="relative rounded-xl overflow-hidden bg-stone-950">
                    {card.photoUrl && (
                      <img
                        src={card.photoUrl}
                        alt={card.name}
                        className={`w-full h-72 object-cover transition ${
                          isBlurred ? "blur-2xl" : ""
                        }`}
                      />
                    )}
                    <div className="absolute bottom-2 right-2 text-[10px] bg-black/50 text-white/80 px-2 py-0.5 rounded">
                      {formatWatermarkText(guestName, eventName || eventSlug)}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-lg font-bold">
                      {card.name}, {card.age}
                    </h2>
                    <p className="text-xs text-amber-300">
                      {card.side} • {card.connectionTag}
                    </p>
                    <p className="text-sm text-stone-200 mt-1">
                      {card.promptAnswer}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      onClick={() => handleSwipe(card._id, "pass", card.name)}
                      className="flex-1 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 flex items-center justify-center gap-1.5 text-sm"
                    >
                      <X className="w-4 h-4" />
                      Pass
                    </button>
                    <button
                      onClick={() => handleSwipe(card._id, "like", card.name)}
                      className="flex-1 py-2.5 rounded-xl bg-amber-400 text-stone-950 font-semibold flex items-center justify-center gap-1.5 text-sm"
                    >
                      <Heart className="w-4 h-4" />
                      Like
                    </button>
                    <button
                      onClick={() => handleReport(card._id)}
                      title="Report Guest"
                      className="p-2.5 rounded-xl bg-stone-800 text-rose-400"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}