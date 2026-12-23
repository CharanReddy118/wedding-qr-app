import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

// Earth's mean radius in meters for Haversine distance
function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 18) || "event";
  const rand = Math.random().toString(36).slice(2, 8);
  return `${base}-${rand}`;
}

// Host creates a new wedding/event room and schedules the 48h auto-wipe
export const createEvent = mutation({
  args: {
    name: v.string(),
    passcode: v.string(),
    mode: v.union(v.literal("swipe"), v.literal("prompts")),
    venueLat: v.number(),
    venueLng: v.number(),
    radiusMeters: v.number(),
    activeFunction: v.string(),
    durationHours: v.number(),
  },
  handler: async (ctx, args) => {
    const cleanName = args.name.trim();
    if (cleanName.length < 3) {
      throw new Error("Event name must be at least 3 characters.");
    }
    if (!/^\d{4}$/.test(args.passcode)) {
      throw new Error("Passcode must be a 4-digit PIN.");
    }

    const clampedRadius = Math.min(2000, Math.max(100, args.radiusMeters));
    const safeHours = Math.min(96, Math.max(1, args.durationHours));

    const now = Date.now();
    const endsAt = now + safeHours * 60 * 60 * 1000;
    const purgeAt = endsAt + FORTY_EIGHT_HOURS_MS;
    const slug = makeSlug(cleanName);

    const eventId = await ctx.db.insert("events", {
      slug,
      name: cleanName,
      passcode: args.passcode,
      mode: args.mode,
      venueLat: args.venueLat,
      venueLng: args.venueLng,
      radiusMeters: clampedRadius,
      activeFunction: args.activeFunction.trim() || "Main Event",
      startsAt: now,
      endsAt,
      purgeAt,
      status: "active",
    });

    // Schedule automatic cleanup 48 hours after event ends
    await ctx.scheduler.runAt(purgeAt, internal.events.wipeEventInternal, {
      eventId,
    });

    return { eventId, slug, purgeAt };
  },
});

// Guest / UI checks PIN and venue geofence before joining
export const verifyEntryGate = query({
  args: {
    slug: v.string(),
    passcode: v.string(),
    guestLat: v.optional(v.number()),
    guestLng: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();

    if (!event || event.status === "wiped") {
      return { allowed: false, reason: "This event room is closed or wiped." };
    }
    if (Date.now() > event.purgeAt) {
      return { allowed: false, reason: "This event has expired." };
    }
    if (event.passcode !== args.passcode) {
      return { allowed: false, reason: "Incorrect 4-digit event PIN." };
    }

    // Enforce geofence whenever coordinates are provided
    if (args.guestLat !== undefined && args.guestLng !== undefined) {
      const distanceMeters = haversineMeters(
        event.venueLat,
        event.venueLng,
        args.guestLat,
        args.guestLng
      );
      if (distanceMeters > event.radiusMeters) {
        return {
          allowed: false,
          reason: `You are ${Math.round(distanceMeters)}m away (venue radius: ${event.radiusMeters}m).`,
        };
      }
    }

    return {
      allowed: true,
      eventId: event._id,
      name: event.name,
      mode: event.mode,
      activeFunction: event.activeFunction,
      purgeAt: event.purgeAt,
    };
  },
});

// Internal scheduled job: wipes all event records & stored guest photos
export const wipeEventInternal = internalMutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event || event.status === "wiped") return;

    const guests = await ctx.db
      .query("guests")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    for (const guest of guests) {
      await ctx.storage.delete(guest.photoStorageId);
      await ctx.db.delete(guest._id);
    }

    const swipes = await ctx.db
      .query("swipes")
      .filter((q) => q.eq(q.field("eventId"), args.eventId))
      .collect();
    for (const swipe of swipes) {
      await ctx.db.delete(swipe._id);
    }

    const matches = await ctx.db
      .query("matches")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();
    for (const match of matches) {
      const msgs = await ctx.db
        .query("messages")
        .withIndex("by_match", (q) => q.eq("matchId", match._id))
        .collect();
      for (const msg of msgs) {
        await ctx.db.delete(msg._id);
      }
      await ctx.db.delete(match._id);
    }

    const reports = await ctx.db
      .query("reports")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();
    for (const rep of reports) {
      await ctx.db.delete(rep._id);
    }

    await ctx.db.patch(args.eventId, { status: "wiped" });
  },
});