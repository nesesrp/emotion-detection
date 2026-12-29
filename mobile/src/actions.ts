// One-tap actions offered under a reply (chosen by the backend from the topic).
// EmoLens Air is fictional: an action only confirms that a request was created; it never invents
// flight times, bag locations or amounts. These replies are marked "demo" in the chat.

// Booking reference: 6 capital letters/digits with at least one of each (same pattern as in the backend).
export const BOOKING_REF = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b/g;

// These actions only work with a booking reference.
const NEEDS_REF = new Set([
  "Track my bag", "Report a missing bag", "Rebook flight", "Request refund", "New departure time", "Manage booking",
  "Request compensation",
]);

// Confirmation text for each action; r is the booking reference.
const RESULT: Record<string, (ref: string) => string> = {
  "Track my bag": (r) => `Bag tracking started for booking ${r}. Baggage Services will send you the status as soon as the bag is scanned.`,
  "Report a missing bag": (r) => `Missing bag report created for booking ${r}. Baggage Services will contact you about delivery.`,
  "Rebook flight": (r) => `Rebooking request sent for booking ${r}. The Rebooking Desk will send you the available options to choose from.`,
  "Request refund": (r) => `Refund request created for booking ${r}. You will get a confirmation by email.`,
  "New departure time": (r) => `You are subscribed to updates for booking ${r}. You will get the new departure time as soon as it is confirmed.`,
  "Manage booking": (r) => `Booking ${r} is open in Manage booking.`,
  "Request compensation": (r) => `Compensation request created for booking ${r}. Customer Relations will review it and reply to you.`,
  "Request a call back": () => "Call back requested. Customer Relations will call you back.",
  "Give feedback": () => "Thank you, your feedback has been sent to In-flight Services.",
  "Airport information": () => "Airport information: check-in desks, gates and services are listed in the Airport guide.",
};

// The bot's answer to a tapped action; asks for the booking reference first when it is needed and not given yet.
export function actionReply(action: string, customerTexts: string[]): { text: string; done: boolean } {
  // Look for a reference in everything the customer wrote and use the last one.
  const refs = customerTexts.join(" ").match(BOOKING_REF);
  const ref = refs ? refs[refs.length - 1] : null;
  if (NEEDS_REF.has(action) && !ref) {
    return { text: "Please type your booking reference first (6 letters and numbers, e.g. AB12CD), then tap the button again.", done: false };
  }
  return { text: (RESULT[action] ?? (() => `${action}: request sent.`))(ref ?? ""), done: true };
}

// Icon of each action button.
export const ACTION_ICON: Record<string, string> = {
  "Track my bag": "locate-outline", "Report a missing bag": "alert-circle-outline", "Rebook flight": "swap-horizontal",
  "Request refund": "card-outline", "New departure time": "time-outline", "Manage booking": "create-outline",
  "Request compensation": "gift-outline", "Request a call back": "call-outline", "Give feedback": "chatbox-ellipses-outline",
  "Airport information": "business-outline",
};
