import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// 1. List matches for a guest (with other guest's summary + reveal status)
export const listMatchesForGuest = query({
  args: {
    eventId: v.id("events"),
    guestId: v.id("guests"),
  },
  handler: async (ctx, args) => {
    const asA = await ctx.db
      .query("matches")
      .withIndex("by_guest_a", (q) => q.eq("guestAId", args.guestId))
      .collect();
    const asB = await ctx.db
      .query("matches")
      .withIndex("by_guest_b", (q) => q.eq("guestBId", args.guestId))
      .collect();

    const allMatches = [...asA, ...asB].filter(
      (m) => m.eventId === args.eventId
    );

    const results = [];
    for (const m of allMatches) {
      const isA = m.guestAId === args.guestId;
      const otherId = isA ? m.guestBId : m.guestAId;
      const other = await ctx.db.get(otherId);
      if (!other || other.isBanned) continue;

      const photoUrl = await ctx.storage.getUrl(other.photoStorageId);
      const bothRevealed = m.revealContactA && m.revealContactB;

      results.push({
        matchId: m._id,
        createdAt: m.createdAt,
        myRevealed: isA ? m.revealContactA : m.revealContactB,
        otherRevealed: isA ? m.revealContactB : m.revealContactA,
        bothRevealed,
        revealedInstagram: bothRevealed ? other.instagramHandle ?? null : null,
        otherGuest: {
          _id: other._id,
          name: other.name,
          side: other.side,
          connectionTag: other.connectionTag,
          promptAnswer: other.promptAnswer,
          photoUrl,
        },
      });
    }

    return results.sort((a, b) => b.createdAt - a.createdAt);
  },
});

// 2. Fetch real-time messages in a match thread
export const getMessages = query({
  args: { matchId: v.id("matches") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_match", (q) => q.eq("matchId", args.matchId))
      .collect();
  },
});

// 3. Send a chat message or quick "Meet at venue spot" chip
export const sendMessage = mutation({
  args: {
    matchId: v.id("matches"),
    senderGuestId: v.id("guests"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (!match) throw new Error("Match not found.");

    const isParticipant =
      match.guestAId === args.senderGuestId ||
      match.guestBId === args.senderGuestId;
    if (!isParticipant) {
      throw new Error("Unauthorized sender.");
    }

    const trimmed = args.body.trim();
    if (!trimmed) return;
    if (trimmed.length > 500) {
      throw new Error("Message is too long (max 500 characters).");
    }

    await ctx.db.insert("messages", {
      matchId: args.matchId,
      senderGuestId: args.senderGuestId,
      body: trimmed,
      createdAt: Date.now(),
    });
  },
});

// 4. Host view: event summary, active function switcher, and reports
export const getHostOverview = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event) return null;

    const guests = await ctx.db
      .query("guests")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const reports = await ctx.db
      .query("reports")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const guestMap = new Map(guests.map((g) => [g._id, g]));
    const enrichedReports = reports.map((r) => ({
      _id: r._id,
      reason: r.reason,
      createdAt: r.createdAt,
      reportedGuestId: r.reportedGuestId,
      reportedGuestName: guestMap.get(r.reportedGuestId)?.name ?? "Unknown",
      isBanned: guestMap.get(r.reportedGuestId)?.isBanned ?? false,
    }));

    return {
      event,
      activeGuestCount: guests.filter((g) => !g.isBanned).length,
      totalGuestCount: guests.length,
      reports: enrichedReports,
    };
  },
});

// 5. Host switches active wedding function (e.g., Haldi -> Sangeet -> Reception)
export const setActiveFunction = mutation({
  args: {
    eventId: v.id("events"),
    activeFunction: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.eventId, {
      activeFunction: args.activeFunction.trim() || "Main Event",
    });
  },
});

// 6. Host bans/unbans a reported guest
export const setGuestBanStatus = mutation({
  args: {
    guestId: v.id("guests"),
    isBanned: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.guestId, { isBanned: args.isBanned });
  },
});