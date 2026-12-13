# Lumière Bridal Booking features

Lumière Bridal Booking combines a client-facing website with a private workspace for one artist or studio. Clients can browse services, enquire about a date and respond to a private quote. The artist reviews the request, checks the schedule, confirms the appointment and tracks payments.

## Customer website

### Studio pages

- **Home** brings together the studio introduction, services, portfolio, artist profile, bridal experience, testimonials, enquiry form, FAQs and booking calls to action.
- **About** introduces the artist and explains the studio’s approach.
- **Portfolio** displays published studio photos and labelled editorial inspiration. Photos open in a full-size gallery with keyboard controls.
- **Services and pricing** displays the current service catalogue, descriptions, durations and prices. Services can have a fixed price, a starting price or a custom quote.
- **Contact** provides email, phone, the studio address where applicable, and configured Instagram and WhatsApp links across the public site.
- Responsive navigation, mobile menu, editorial photography and motion with reduced-motion support.
- Published booking and cancellation policies, plus an enquiry privacy notice.

### Booking enquiry

Clients can use the same account-free form on the homepage or at `/book`.

| Step                | Features                                                                                                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Your event**   | Choose a wedding, engagement, bridal trial or special occasion. Browse preliminary calendar availability, including limited and unavailable dates. Enter a ready-by time when the event calls for one.                                                                  |
| **2. Services**     | Choose event-compatible services and quantities for yourself and your bridal party. See live service estimates and starting-price or custom-quote guidance. Bridal trials are separate appointments.                                                                    |
| **3. Location**     | Choose studio, mobile or undecided, subject to the studio’s operating mode and selected services. Provide a venue, suburb or full address. The form checks exact timing once enough information is available and offers manual review for uncertain locations or times. |
| **4. Your details** | Enter name, email and phone. Add optional notes and up to three inspiration photos. Review the booking terms and privacy information before agreeing.                                                                                                                   |
| **Review**          | Check the event, requested services and quantities, estimated price, location and contact details. Edit each section while keeping the rest of the form.                                                                                                                |
| **Receipt**         | See the saved enquiry reference, date, estimated service total, duration and review status. The studio can send an email acknowledgement.                                                                                                                               |

- The appointment stays an enquiry until the artist confirms it. Submitting the form creates no confirmed appointment or permanent reservation.
- Required-field validation, keyboard-accessible controls, submission feedback and retry protection help clients recover from mistakes or a failed request.

### Private wedding quote

- Open a private quote link without creating an account.
- Review the date, venue, ready-by time, included services, quantities, rates, custom charges and full total.
- Review deposit requirements, balance due date and payment instructions when supplied.
- Accept the current quote or request changes with a note. Superseded versions cannot be accepted.
- Quote acceptance records the client’s decision. The artist confirms the booking separately after any required deposit and availability checks.

## Artist management system

### Overview and navigation

- Dashboard totals for new enquiries, total bookings, booked value and completed appointments, with Today, This week and This month ranges.
- Booking trend chart by appointment date and a status breakdown for completed, upcoming and cancelled bookings.
- Today’s schedule shows appointments, open time and operational segments. The week-at-a-glance panel browses booking counts by day and links to the corresponding calendar date.
- Enquiries needing attention, quick booking creation, unread notifications and links to the live website.
- Global search across customers, enquiries and bookings. Searchable and filterable directories support sorting and pagination where available.

### Enquiries

- View incoming and historical enquiries by status and open their contact details, event, service quantities, cost estimate, location, timing, notes and inspiration photos.
- Edit an enquiry, start review, request more information, suggest another time, record a client reply, decline or confirm.
- Temporarily hold a valid slot, see the expiry and release it when plans change.
- Resolve an approximate or undecided location before holding or booking a time.
- Keep private artist notes and a timestamped activity history.

### Quotes and payments

- Create a wedding quote from an enquiry and start with its date, timing, venue and requested services.
- Edit quantities and rates, add custom charges such as another artist or travel, and specify inclusions, deposit requirements, balance deadlines and payment instructions.
- Save drafts, publish a version, copy its private link and view revision history. Pricing or scope changes can produce a superseding version that needs fresh acceptance.
- View the client’s acceptance or change request. Track deposit, recorded payments and outstanding balance separately from booking status.
- Record deposits and later payments manually. Confirm the wedding after checking schedule conflicts and any outstanding required deposit.

### Bookings

- Create a booking manually or confirm an enquiry into a linked booking. Add a new customer or select an existing one inside the booking form.
- Schedule by appointment start or ready-by time. Pick multiple services and quantities and view the resulting schedule and cost estimate.
- Adjust the appointment, agreed price, travel, preparation and packing when needed.
- Edit, reschedule, duplicate into a new draft, cancel or mark an appointment complete.
- Keep recorded service and price details on existing bookings when the public service catalogue changes.

### Calendar and availability

- Day, Week, Month and Agenda views, with date navigation, filtering, configurable display hours, working density and snapping intervals.
- View confirmed appointments, holds, blocked time, breaks, personal time, travel, traffic, preparation, setup, packing and buffers. Toggle operational detail and selected statuses independently.
- Click, tap or drag an available slot to open the booking or blocking tools. Open an appointment from the calendar to inspect contact, timing, travel and notes.
- Move and resize supported appointments using previews and explicit confirmation. On clock-change dates, use Day view for accurate local timing.
- Configure weekly hours with multiple periods, date-specific hours, days off, notice, how far ahead clients can enquire, booking intervals, temporary hold length and bridal early starts.
- Set Studio, Mobile or Hybrid operation. Configure service areas, usual travel time, traffic allowance, preparation, packing, maximum distance, standard travel fee and optional per-kilometre charges. The private departure address stays in the workspace.

### Customer directory

- Search, create and edit customer profiles with contact details, preferences, special requirements and private notes.
- View each customer’s enquiry and appointment history.
- Reuse customer records through normalised email and phone matching. Contradictory matches are flagged for review.
- Remove unlinked customer records with confirmation. Linked appointment history is protected.

### Service catalogue

- Create, edit, activate and deactivate services.
- Configure name, description, category, image, price type, price, duration, preparation, supported locations and maximum quantity.
- Identify bridal services for ready-by scheduling. Publish active catalogue updates to the website and enquiry form.

### Website editor and business settings

- Edit business name, artist name, contact details, studio location, brand colour and logo.
- Update homepage copy and artist bio.
- Upload, reorder and remove portfolio photos and edit their alternative text.
- Create, update and remove testimonials. Manage Instagram and WhatsApp details, booking policy and cancellation policy.
- Set time zone, language and region, currency, date and time formats, and in-app notification preferences.
- Use owner sign-in, sign-out and password reset in the configured live environment.

### Notifications and email

- View in-app notifications with unread counts and mark one or all as read. Open the relevant record directly.
- The configured email service can send enquiry acknowledgements and appointment updates, including confirmation, rescheduling and cancellation. Clients can also receive requests for information, alternative proposals and declines. The artist receives supported business updates.
- Email work is queued after the database records the event, with retry, duplicate protection and delivery-status handling. Live delivery depends on provider configuration.

## Shared scheduling and data safeguards

- The website and management workspace use the same business rules and service data. The server checks current prices and availability before saving a live enquiry or reservation.
- Scheduling accounts for working hours, blocked time, holds, preparation, packing, travel between appointments and daylight-saving changes. Conflicting reservations are rejected in the database.
- The live workspace uses Neon PostgreSQL, protected owner sessions and separate public and private media access. Public availability exposes date and time options, while customer records, inspiration photos and the artist’s departure address remain protected.
- Demo mode uses fictional browser-local records. Live booking emails, media and background jobs depend on the configured deployment.
- Payments are recorded manually. Accepting a quote or recording a deposit does not charge the client online.
