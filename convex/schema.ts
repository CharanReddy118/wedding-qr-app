import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // 1. One row per wedding or event room
  events: defineTable({
    slug: v.string(), // e.g., "sangeet-8f3k9a" (unguessable URL)
    name: v.string(), // e.g., "Ananya & Rohit's Sangeet"
    passcode: v.string(), // 4-digit PIN printed under the QR
    mode: v.union(v.literal("swipe"), v.literal("prompts")),
    // Geofence settings (for 300-500m QR radius check)
    venueLat: v.number(),
    venueLng: v.number(),
    radiusMeters: v.number(),
    // Multi-function wedding support (Haldi / Mehendi / Sangeet / Reception)
    activeFunction: v.string(),
    startsAt: v.number(),
    endsAt: v.number(),
    purgeAt: v.number(), // endsAt + 48 hours (auto-wipe trigger)
    status: v.union(v.literal("active"), v.literal("ended"), v.literal("wiped")),
  }).index("by_slug", ["slug"]),

  // 2. Single guests inside an event
  guests: defineTable({
    eventId: v.id("events"),
    name: v.string(),
    birthYear: v.number(), // Stored for age calc; exact DOB never shown
    ageConfirmedAt: v.number(), // Locked once joined
    side: v.union(
      v.literal("Bride Side"),
      v.literal("Groom Side"),
      v.literal("Friend / Plus One")
    ),
    connectionTag: v.string(), // e.g., "Bride's College Crew"
    promptAnswer: v.string(),
    photoStorageId: v.id("_storage"), // Compressed <=50 KB WebP file
    instagramHandle: v.optional(v.string()), // NEVER sent in swipe feed
    consentVersion: v.string(),
    isBanned: v.boolean(),
  }).index("by_event", ["eventId"]),

  // 3. Likes & Passes
  swipes: defineTable({
    eventId: v.id("events"),
    fromGuestId: v.id("guests"),
    toGuestId: v.id("guests"),
    direction: v.union(v.literal("like"), v.literal("pass")),
    createdAt: v.number(),
  })
    .index("by_from_guest", ["fromGuestId"])
    .index("by_pair", ["fromGuestId", "toGuestId"]),

  // 4. Mutual Matches + Double-Confirm Social Reveal
  matches: defineTable({
    eventId: v.id("events"),
    guestAId: v.id("guests"),
    guestBId: v.id("guests"),
    revealContactA: v.boolean(), // Guest A taps "Share my IG"
    revealContactB: v.boolean(), // Guest B taps "Share my IG"
    createdAt: v.number(),
  })
    .index("by_event", ["eventId"])
    .index("by_guest_a", ["guestAId"])
    .index("by_guest_b", ["guestBId"]),

  // 5. Real-time Chat Messages inside a Match
  messages: defineTable({
    matchId: v.id("matches"),
    senderGuestId: v.id("guests"),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_match", ["matchId"]),

  // 6. Safety Reports (Underage / Wrong Age / Harassment)
  reports: defineTable({
    eventId: v.id("events"),
    reporterId: v.id("guests"),
    reportedGuestId: v.id("guests"),
    reason: v.string(),
    createdAt: v.number(),
  }).index("by_event", ["eventId"]),
});