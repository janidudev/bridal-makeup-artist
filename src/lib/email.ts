const copy = {
  "Enquiry received":
    "We’ve received your request and will review availability before confirming your appointment.",
  "Booking confirmed":
    "Your appointment is confirmed. Keep this reference handy if you need to contact the studio.",
  "Enquiry declined":
    "We’re unable to accommodate your request. Thank you for considering the studio.",
  "Alternative proposed":
    "There’s an alternative appointment time available. Please reply if the suggested time works for you.",
  "Additional information requested":
    "Could you send the additional details below so we can review your request?",
  "Booking rescheduled": "Your booking has moved to the time outlined below.",
  "Booking cancelled":
    "This booking has been cancelled. Please contact the studio if you have any questions.",
  "Upcoming appointment":
    "Your appointment is coming up. See the details below and let the studio know if your plans change.",
} as const;

export function bookingEmail(
  event: keyof typeof copy,
  name: string,
  reference: string,
  business: string,
  details?: string,
) {
  return {
    subject: event + " · " + reference,
    text: [
      "Hi " + name + ",",
      copy[event],
      details,
      "Booking reference " + reference,
      business,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
