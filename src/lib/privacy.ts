export interface GuestSession {
  eventId: string;
  slug: string;
  guestId: string;
  guestName: string;
}

const sessionKey = (slug: string) => `wedding_qr_session_${slug}`;

export function loadGuestSession(slug: string): GuestSession | null {
  try {
    const raw = sessionStorage.getItem(sessionKey(slug));
    if (!raw) return null;
    return JSON.parse(raw) as GuestSession;
  } catch {
    return null;
  }
}

export function saveGuestSession(session: GuestSession): void {
  try {
    sessionStorage.setItem(sessionKey(session.slug), JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function clearGuestSession(slug: string): void {
  try {
    sessionStorage.removeItem(sessionKey(slug));
  } catch {
    // Ignore
  }
}

export function formatWatermarkText(viewerName: string, eventName: string): string {
  const cleanViewer = viewerName.trim() || "Guest";
  const cleanEvent = eventName.trim() || "Event Room";
  return `${cleanViewer} • ${cleanEvent}`;
}