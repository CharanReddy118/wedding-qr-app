import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

// 1. Generate an upload URL for a compressed guest photo in Convex Storage
export const generatePhotoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

// 2. Guest joins an event with server-side 18+ age check
export const joinEventGuest = mutation({
  args: {
    eventId: v.id("events"),
    name: v.string(),
    birthYear: v.number(),
    side: v.union(
      v.literal("Bride Side"),
      v.literal("Groom Side"),
      v.literal("Friend / Plus One")
    ),
    connectionTag: v.string(),
    promptAnswer: v.string(),
    photoStorageId: v.id("_storage"),
    instagramHandle: v.optional(v.string()),
    consentVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event || event.status !== "active" || Date.now() > event.purgeAt) {
      throw new Error("This event room is not active.");
    }

    const currentYear = new Date().getFullYear();
    const approxAge = currentYear - args.birthYear;
    if (args.birthYear < 1925 || approxAge < 18) {
      throw new Error("You must be 18 or older to join this event room.");
    }

    const cleanName = args.name.trim();
    if (cleanName.length < 2) {
      throw new Error("Please enter your display name.");
    }

    const cleanIg = args.instagramHandle?.trim().replace(/^@+/, "") || undefined;

    const guestId = await ctx.db.insert("guests", {
      eventId: args.eventId,
      name: cleanName,
      birthYear: args.birthYear,
      ageConfirmedAt: Date.now(),
      side: args.side,
      connectionTag: args.connectionTag.trim() || "Wedding Guest",
      promptAnswer: args.promptAnswer.trim(),
      photoStorageId: args.photoStorageId,
      instagramHandle: cleanIg,
      consentVersion: args.consentVersion,
      isBanned: false,
    });

    return { guestId };
  },
});

// 3. Discovery feed: excludes self, already-swiped guests, banned guests, and IG handles
export const getDiscoveryFeed = query({
  args: {
    eventId: v.id("events"),
    viewerGuestId: v.id("guests"),
  },
  handler: async (ctx, args) => {
    const viewer = await ctx.db.get(args.viewerGuestId);
    if (!viewer || viewer.isBanned || viewer.eventId !== args.eventId) {
      return [];
    }

    const mySwipes = await ctx.db
      .query("swipes")
      .withIndex("by_from_guest", (q) => q.eq("fromGuestId", args.viewerGuestId))
      .collect();

    const alreadySeenIds = new Set<Id<"guests">>([args.viewerGuestId]);
    for (const s of mySwipes) {
      alreadySeenIds.add(s.toGuestId);
    }

    const eventGuests = await ctx.db
      .query("guests")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const currentYear = new Date().getFullYear();
    const candidates = [];

    for (const g of eventGuests) {
      if (g.isBanned || alreadySeenIds.has(g._id)) continue;
      const photoUrl = await ctx.storage.getUrl(g.photoStorageId);
      candidates.push({
        _id: g._id,
        name: g.name,
        age: currentYear - g.birthYear,
        side: g.side,
        connectionTag: g.connectionTag,
        promptAnswer: g.promptAnswer,
        photoUrl,
      });
    }

    return candidates;
  },
});

// 4. Record like/pass and create a match atomically on mutual likes
export const recordSwipe = mutation({
  args: {
    eventId: v.id("events"),
    fromGuestId: v.id("guests"),
    toGuestId: v.id("guests"),
    direction: v.union(v.literal("like"), v.literal("pass")),
  },
  handler: async (ctx, args) => {
    if (args.fromGuestId === args.toGuestId) {
      throw new Error("Cannot swipe on yourself.");
    }

    const existing = await ctx.db
      .query("swipes")
      .withIndex("by_pair", (q) =>
        q.eq("fromGuestId", args.fromGuestId).eq("toGuestId", args.toGuestId)
      )
      .unique();

    if (!existing) {
      await ctx.db.insert("swipes", {
        eventId: args.eventId,
        fromGuestId: args.fromGuestId,
        toGuestId: args.toGuestId,
        direction: args.direction,
        createdAt: Date.now(),
      });
    }

    if (args.direction !== "like") {
      return { matched: false as const };
    }

    // Check if the other person already liked fromGuestId
    const reverseSwipe = await ctx.db
      .query("swipes")
      .withIndex("by_pair", (q) =>
        q.eq("fromGuestId", args.toGuestId).eq("toGuestId", args.fromGuestId)
      )
      .unique();

    if (reverseSwipe && reverseSwipe.direction === "like") {
      const matchId = await ctx.db.insert("matches", {
        eventId: args.eventId,
        guestAId: args.toGuestId,
        guestBId: args.fromGuestId,
        revealContactA: false,
        revealContactB: false,
        createdAt: Date.now(),
      });
      return { matched: true as const, matchId };
    }

    return { matched: false as const };
  },
});

// 5. Toggle double-opt-in contact reveal inside a match
export const toggleContactReveal = mutation({
  args: {
    matchId: v.id("matches"),
    guestId: v.id("guests"),
    reveal: v.boolean(),
  },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (!match) throw new Error("Match not found.");

    if (match.guestAId === args.guestId) {
      await ctx.db.patch(args.matchId, { revealContactA: args.reveal });
    } else if (match.guestBId === args.guestId) {
      await ctx.db.patch(args.matchId, { revealContactB: args.reveal });
    } else {
      throw new Error("Guest is not part of this match.");
    }
  },
});

// 6. Report / block a guest for host moderation
export const reportGuest = mutation({
  args: {
    eventId: v.id("events"),
    reporterId: v.id("guests"),
    reportedGuestId: v.id("guests"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("reports", {
      eventId: args.eventId,
      reporterId: args.reporterId,
      reportedGuestId: args.reportedGuestId,
      reason: args.reason.trim() || "Flagged by guest",
      createdAt: Date.now(),
    });
  },
});