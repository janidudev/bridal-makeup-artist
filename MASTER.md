# MASTER PROMPT: Bridal & Makeup Artist Booking Management System

## 1. Role and objective

Act as a senior product designer, UX architect and frontend engineer with extensive experience building premium business management applications.

Build a complete, professional, responsive booking management system specifically designed for bridal and makeup artists.

The application must support three types of businesses:

- Salon-based makeup artists.
- Mobile makeup artists who travel to customer locations.
- Hybrid makeup artists who operate from a salon and travel to customers.

The primary objective is to reduce manual administrative work, simplify booking enquiries, manage customers, prevent scheduling conflicts and organise travel between appointments.

This is initially a standalone system for individual businesses, not a multi-tenant SaaS platform. However, the codebase must be reusable, configurable and structured for future SaaS expansion.

Focus on building a polished, fully interactive frontend with realistic mock data and working UI interactions before implementing production backend integrations.

## 2. Technology stack

Use the following technologies:

- Next.js with App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React icons
- React Hook Form
- Zod validation
- TanStack Table for data tables
- date-fns for date and time management
- FullCalendar or a well-designed custom calendar for appointment scheduling
- Recharts only where meaningful data visualisation is required
- Zustand or React Context where shared application state is necessary

Use reusable components, strict TypeScript types, clean architecture and consistent design tokens.

Do not introduce unnecessary dependencies.

## 3. Design direction

The application must look like a professionally designed commercial software product created by an experienced human product designer.

It must NOT look like a generic AI-generated dashboard or template.

Take inspiration from the design quality, information hierarchy and usability of Linear, Stripe, Notion, Calendly and modern professional booking management platforms.

Do not directly copy their interfaces.

### Visual design requirements

- Clean, minimal and functional.
- Neutral, predominantly white and off-white surfaces.
- Subtle warm grey backgrounds.
- Dark charcoal typography.
- One restrained, configurable accent colour.
- Thin, subtle borders.
- Consistent spacing.
- Clear visual hierarchy.
- Professional data tables.
- Compact but comfortable information density.
- Carefully designed empty states.
- Consistent component sizing.
- Minimal shadows.
- Accessible colour contrast.
- Geist or Inter typography.
- Responsive desktop, tablet and mobile layouts.

Use shadcn/ui components as the foundation, but customise their styling where necessary to create a cohesive product identity.

### Strictly avoid

- Excessive gradients.
- Glassmorphism.
- Glowing elements.
- Oversized headings.
- Excessively rounded cards.
- Large decorative illustrations inside the dashboard.
- Unnecessary coloured backgrounds.
- Random pastel cards.
- Excessive badges.
- Emoji icons.
- Unnecessary charts.
- Excessive animations.
- Floating decorative shapes.
- Generic AI-generated marketing language.
- Excessive whitespace that reduces usability.
- Repeated cards surrounding every piece of information.
- Unnecessary welcome banners.
- Em dashes in interface copy.
- Fake functionality or buttons that do nothing.

The application should feel like a real operational business tool, not a landing page or a design experiment.

## 4. Application layout

Create a professional administration layout using the shadcn/ui Sidebar component.

### Desktop sidebar

Workspace:

- Overview
- Enquiries
- Bookings
- Calendar
- Customers

Business:

- Services & Pricing
- Availability
- Travel Settings

Website:

- Website Management
- Portfolio

Preferences:

- Settings

At the bottom of the sidebar, include the business profile, account settings and logout.

The sidebar should be collapsible.

### Top navigation

Include:

- Breadcrumb navigation.
- Current page title where appropriate.
- Global search.
- Notification menu.
- Quick-create booking button.
- User profile dropdown.

Keep the navigation compact and uncluttered.

On mobile, use a responsive sidebar drawer with accessible navigation.

## 5. Overview dashboard

Create a practical dashboard that helps the artist understand what requires attention today.

Do not turn the dashboard into an unnecessary analytics platform.

### Summary metrics

Display:

- New enquiries.
- Upcoming confirmed bookings.
- Today's appointments.
- Total customers.

Use compact, neutral metric cards with restrained styling.

### Today's schedule

Display a chronological schedule containing:

- Appointment time.
- Customer name.
- Service.
- Appointment location.
- Booking status.
- Travel blocks.
- Preparation blocks.
- Equipment packing blocks.

Clearly distinguish service appointments from travelling and preparation time.

### Recent enquiries

Display a clean table containing:

- Customer.
- Requested services.
- Event date.
- Location.
- Estimated duration.
- Status.
- Date received.
- Actions.

Allow the artist to open the complete enquiry details.

### Upcoming bookings

Show upcoming appointments with relevant customer, location and timing information.

### Quick actions

Provide functional actions for:

- Create booking.
- Add customer.
- Block availability.
- Add service.

Prioritise useful operational information over decorative visualisations.

## 6. Booking enquiry management

Create a dedicated enquiries page using a professional shadcn/ui data table.

### Table columns

- Customer name.
- Services.
- Event date.
- Requested ready-by time.
- Location type.
- Estimated duration.
- Estimated price.
- Status.
- Received date.
- Actions.

### Filters

- Search.
- Enquiry status.
- Date range.
- Service category.
- Appointment location.

### Enquiry statuses

- New.
- Under review.
- Awaiting customer response.
- Accepted.
- Declined.

Use subtle status badges with consistent colours.

### Enquiry detail interface

Open enquiry details in a spacious Sheet or dedicated detail page.

Display:

- Customer contact information.
- Event details.
- Selected services and quantities.
- Estimated service duration.
- Requested ready-by time.
- Proposed appointment start time.
- Appointment address.
- Estimated travelling time.
- Preparation and packing requirements.
- Estimated price.
- Customer notes.
- Private artist notes.
- Activity history.

Provide working actions to:

- Accept and confirm booking.
- Decline enquiry.
- Propose an alternative time.
- Edit services and quantities.
- Adjust appointment duration.
- Adjust travel duration.
- Adjust pricing.
- Add private notes.
- Request additional information.
- Place a temporary hold on an appointment slot.

Before confirmation, display a scheduling conflict check.

Pending enquiries must not permanently block availability.

## 7. Booking management

Create a separate page for confirmed and historical bookings.

Include:

- Upcoming bookings.
- Completed bookings.
- Cancelled bookings.
- Search and filtering.
- Booking details.
- Appointment editing.
- Rescheduling.
- Cancellation.
- Mark as completed.
- Private notes.
- Customer information.
- Service breakdown.
- Pricing breakdown.
- Travel information.

Allow the artist to manually create a booking received through WhatsApp, Instagram, telephone or an in-person conversation.

Manual bookings must use the same availability and conflict-checking rules as website enquiries.

### Booking lifecycle

New enquiry → Under review → Confirmed booking → Completed.

Alternative outcomes include declined, awaiting customer response and cancelled.

## 8. Interactive booking calendar

Build a professional calendar designed for daily business operations.

Support:

- Day view.
- Week view.
- Month view.
- Today button.
- Previous and next navigation.
- Date selection.
- Appointment creation.
- Appointment editing.
- Appointment details.
- Availability blocking.
- Rescheduling.
- Cancellation.

### Calendar event types

- Confirmed appointments.
- Pending enquiries.
- Temporary holds.
- Travelling time.
- Equipment preparation.
- Equipment packing.
- Breaks.
- Personal appointments.
- Blocked availability.

Use subtle and consistent event colours.

The weekly and daily views must clearly show the duration of each appointment and the reserved time between appointments.

Clicking a calendar event should open its details.

Clicking an available time slot should allow manual booking creation or availability blocking.

Support drag-and-drop rescheduling if it can be implemented reliably. Validate scheduling conflicts before applying changes.

Do not display travel time as available booking time.

## 9. Smart availability management

Create an availability settings page that is easy for non-technical makeup artists to understand.

### Weekly working schedule

Allow the artist to:

- Enable or disable individual working days.
- Set different working hours for each day.
- Add multiple working periods.
- Configure breaks.
- Copy working hours to other days.

### Date-specific availability

Allow:

- Blocking individual dates.
- Blocking date ranges.
- Adding holidays.
- Adding personal appointments.
- Configuring special working hours.
- Allowing early morning bridal appointments.

### Booking rules

Include:

- Minimum advance booking notice.
- Maximum advance booking period.
- Default preparation duration.
- Default packing duration.
- Default appointment buffer.
- Temporary hold duration.

The availability engine must consider existing confirmed bookings, active temporary holds, working hours, blocked periods, service duration, travel time and ready-by requirements.

Recheck availability whenever a booking is confirmed, edited or rescheduled.

## 10. Business operating modes

Create a simple configuration interface for three operating modes.

### Salon-based

Customers visit the artist's business location.

Configure:

- Salon address.
- Salon working hours.
- Available salon services.

### Mobile

The artist travels to customer locations.

Configure:

- Usual departure location.
- Service areas.
- Maximum travel distance.
- Default travel duration.
- Traffic safety buffer.
- Setup and packing duration.

### Hybrid

The artist accepts both salon and mobile appointments.

The system must consider travel between:

- Salon and customer location.
- Customer location and salon.
- Customer location and another customer location.
- Artist's starting location and first appointment.

Allow individual services to be restricted to salon, mobile or both.

Do not expose the artist's private departure address to customers.

## 11. Travel management

Travel-aware scheduling is a core differentiating feature.

Create a clean travel settings interface containing:

- Default travelling duration.
- Traffic safety buffer.
- Equipment setup time.
- Equipment packing time.
- Maximum travel distance.
- Service areas.
- Fixed travel charges.
- Optional per-kilometre travel charges.
- Manual travel adjustments.

For the initial version, support configurable and manually entered travel estimates.

Structure the travel calculation service so that Google Maps Places and Routes APIs can be integrated later without redesigning the application.

Do not pretend to calculate real driving routes without a mapping API.

### Scheduling example

Existing bridal appointment:

6:00 AM to 9:00 AM.

Equipment packing:

9:00 AM to 9:15 AM.

Travelling time:

9:15 AM to 10:00 AM.

Traffic buffer:

10:00 AM to 10:15 AM.

Equipment setup:

10:15 AM to 10:30 AM.

Earliest next appointment:

10:30 AM.

Display these blocks clearly within the calendar.

When inserting an appointment between existing bookings, check both the previous and following appointments.

If travel estimates are unavailable or uncertain, mark the enquiry as requiring manual review.

## 12. Customer management

Create a lightweight customer relationship management system.

### Customer directory

Display:

- Customer name.
- Email.
- Phone number.
- Total bookings.
- Last appointment.
- Upcoming appointment.
- Actions.

Support:

- Customer search.
- Filtering.
- Manual customer creation.
- Editing customer information.

### Customer profile

Display:

- Contact information.
- Booking history.
- Upcoming bookings.
- Previous services.
- Customer preferences.
- Special requirements.
- Private artist notes.
- Activity history.

Automatically create or link customer profiles when enquiries are submitted.

Avoid unnecessary CRM complexity.

## 13. Services and pricing management

Allow the artist to create, edit, activate and deactivate services.

Each service should support:

- Service name.
- Category.
- Description.
- Service duration.
- Price.
- Pricing type.
- Available appointment locations.
- Quantity selection.
- Preparation requirements.
- Optional service image.
- Active or inactive status.

### Example service categories

- Bridal.
- Bridesmaids.
- Hair styling.
- Party and event makeup.
- Bridal trials.
- Additional services.

### Pricing types

- Fixed price.
- Starting from.
- Custom quotation.

Allow the artist to create bridal packages and optional add-on services.

Service information should automatically appear on the customer booking form and public website.

## 14. Customer-facing booking experience

Create a separate public booking interface that is visually distinct from the administration dashboard.

The booking experience must feel premium, elegant, trustworthy and effortless.

Use the same shadcn/ui foundation, but apply the makeup artist's configurable branding.

### Customer booking design

- Mobile-first.
- Clean typography.
- Restrained neutral colours.
- Elegant spacing.
- Clear progress indicator.
- Large, accessible touch targets.
- Minimal distractions.
- No account creation required.
- Clear pricing information.
- Clear booking confirmation expectations.

On desktop, use a main booking form with a sticky booking summary on the right.

On mobile, use a single-column layout with a collapsible booking summary and a clear bottom navigation action.

Avoid displaying every form field on one screen.

### Step 1: Select services

Display available services grouped by category.

Each service should show:

- Service name.
- Short description.
- Duration.
- Price or pricing type.
- Quantity selector where applicable.

Allow customers to select multiple services.

Example:

- Bridal hair and makeup × 1.
- Bridesmaid makeup × 3.
- Family member makeup × 1.
- Additional hair styling × 2.

Automatically calculate estimated total duration and pricing.

Do not build a separate bridal group calculator page. Integrate group booking functionality naturally into service selection.

### Step 2: Appointment location

Display only the location options supported by the artist.

Options may include:

- Artist's salon.
- Customer's home.
- Wedding venue.
- Other location.

For mobile appointments, collect:

- Venue name.
- Street address.
- City or suburb.
- Postal code.
- Additional location instructions.

Validate supported service areas where possible.

### Step 3: Event date and timing

Allow the customer to select an event date using a clean calendar interface.

For bridal appointments, ask:

"What time do you need to be ready?"

For ordinary makeup appointments, allow the customer to select a preferred appointment start time.

Calculate a suggested start time based on selected service durations.

Consider:

- Total service duration.
- Working hours.
- Existing appointments.
- Travel requirements.
- Preparation time.
- Packing time.
- Traffic buffers.

Show suitable appointment options.

When no suitable appointment is available, allow the customer to submit a special request for manual review.

### Step 4: Customer details

Collect:

- Full name.
- Email address.
- Phone or WhatsApp number.
- Event type.
- Special requirements.
- Additional notes.
- Optional makeup inspiration images.

Use proper field labels, inline validation and helpful error messages.

Avoid unnecessary questions.

### Step 5: Review and submit

Display a complete booking summary containing:

- Selected services and quantities.
- Event date.
- Appointment location.
- Required ready-by time.
- Proposed start time.
- Estimated service duration.
- Estimated service price.
- Estimated travel charges, if available.
- Customer information.
- Additional notes.

Clearly communicate that estimated pricing and appointment times are subject to artist confirmation.

Include booking policy acknowledgement.

Use "Submit booking enquiry" rather than "Confirm booking".

### Step 6: Enquiry success

Display a professionally designed confirmation screen.

Include:

- Successful enquiry submission.
- Unique enquiry reference.
- Summary of the request.
- Expected next steps.
- Artist contact information.

Clearly explain that the enquiry has been received but the appointment is not yet confirmed.

## 15. Bridal group booking logic

Support multiple services and quantities within a single enquiry.

Calculate the total estimated duration using:

Total duration = Sum of service duration multiplied by selected quantity.

Calculate estimated service pricing using the same quantity-based approach for fixed-price services.

Example:

- Bridal hair and makeup: 180 minutes.
- Three bridesmaids: 180 minutes.
- Family member makeup: 45 minutes.

Total service duration: 405 minutes.

The initial system assumes one makeup artist performs services sequentially.

Allow the artist to manually adjust the total duration and pricing before confirming.

Multiple artist scheduling and parallel service execution are outside the initial scope.

## 16. Ready-by scheduling

For bridal bookings, calculate the appointment start time backwards from the customer's required ready-by time.

Example:

Customer ready-by time: 11:00 AM.

Total service duration: 3 hours.

Makeup start time: 8:00 AM.

Equipment setup: 15 minutes.

Planned venue arrival: 7:45 AM.

Travel duration: 45 minutes.

Traffic buffer: 15 minutes.

Required departure time: 6:45 AM.

Display this information clearly within the artist's enquiry details.

The customer should primarily see the proposed service start time and ready-by time.

The artist must be able to adjust timings manually.

Handle appointments that require departure or preparation on the previous calendar day.

## 17. Website management

The business receives a complimentary professional website with the booking management system.

Create a simple website management interface for updating:

- Business name.
- Logo.
- Brand colours.
- Homepage headline.
- About section.
- Portfolio.
- Testimonials.
- Contact details.
- Social media links.
- Booking policies.

Create a portfolio manager supporting image upload, preview, deletion and reordering.

Services and pricing must be synchronised with the booking system.

Do not build a complicated drag-and-drop website builder.

Use a reusable, configurable website template that can be personalised for each business.

The public website should include:

- Home.
- About.
- Portfolio.
- Services and pricing.
- Booking enquiry.
- Contact.

## 18. Notifications

Create an in-app notification centre.

Support notification UI for:

- New enquiry received.
- Booking confirmed.
- Booking rescheduled.
- Booking cancelled.
- Customer response received.
- Upcoming appointment.

Include unread indicators, mark-as-read functionality and notification timestamps.

Create email notification templates for core booking events.

For the frontend prototype, simulate notification delivery and clearly distinguish simulated notifications from real email delivery.

Do not claim that real emails or WhatsApp messages have been sent without an implemented integration.

## 19. Business settings

Create settings pages for:

- Business profile.
- Personal profile.
- Branding.
- Business operating mode.
- Business address.
- Currency.
- Business time zone.
- Date and time formats.
- Booking policies.
- Cancellation policies.
- Notification preferences.
- Account and security.

Include login, password reset and account-related UI.

Authentication can be simulated during frontend development, but production authentication must be implemented securely before deployment.

## 20. shadcn/ui component usage

Use appropriate shadcn/ui components throughout the application:

- Sidebar
- Breadcrumb
- Button
- Input
- Textarea
- Select
- Checkbox
- Radio Group
- Switch
- Calendar
- Popover
- Dialog
- Alert Dialog
- Sheet
- Drawer
- Dropdown Menu
- Command
- Tabs
- Table
- Badge
- Avatar
- Tooltip
- Separator
- Skeleton
- Scroll Area
- Progress
- Card
- Form
- Sonner

Do not use a component simply because it is available.

Use tables for structured information, sheets for contextual editing, dialogs for focused actions and full pages for complex workflows.

Avoid placing unnecessary cards inside other cards.

## 21. Interaction and usability requirements

All core interactions must work.

Implement:

- Functional navigation.
- Form validation.
- Search.
- Filtering.
- Sorting.
- Pagination where appropriate.
- Create, edit and delete interactions.
- Booking status changes.
- Service quantity calculations.
- Estimated pricing calculations.
- Ready-by calculations.
- Calendar interactions.
- Availability configuration.
- Manual booking creation.
- Scheduling conflict detection.
- Notification state changes.
- Confirmation dialogs.
- Loading states.
- Empty states.
- Error states.
- Success feedback.

Use realistic seeded mock data and persistent local storage for the initial frontend prototype where appropriate.

Keep the data layer separate so that a real backend can replace the mock implementation later.

Do not create disconnected static screens.

For example, accepting an enquiry must update the booking list, dashboard metrics, customer history and calendar.

Cancelling a booking must release its reserved availability.

Changes to service pricing and duration must update the customer booking experience without altering historical confirmed booking details.

## 22. Responsive design

The administration dashboard must work well on desktop, tablet and mobile.

Desktop is the primary administration experience, but artists must also be able to manage enquiries and appointments from their phones.

The customer booking experience must prioritise mobile usability.

Ensure:

- No horizontal page overflow.
- Responsive data tables.
- Mobile-friendly calendar views.
- Accessible dialogs and drawers.
- Appropriate touch target sizes.
- Readable typography.
- Responsive booking summaries.
- Keyboard navigation.
- Visible focus states.
- Accessible form labels.

## 23. Code architecture

Build the application using a reusable, feature-based architecture.

Separate:

- Layout components.
- Shared UI components.
- Booking components.
- Calendar components.
- Customer components.
- Service components.
- Availability components.
- Travel components.
- Website components.
- Data models.
- Mock repositories.
- Validation schemas.
- Business logic.
- Utility functions.
- Business configuration.

Centralise business branding and settings.

Never hardcode business names, services, prices, currency or contact information throughout the application.

Make it possible to deploy the same application for different makeup artists by changing business configuration and connecting a separate database.

Prepare the architecture for future multi-tenant SaaS development without implementing SaaS infrastructure now.

## 24. Features outside the initial scope

Do not implement the following unless specifically requested:

- SaaS subscription billing.
- Multi-tenant administration.
- Automated SaaS onboarding.
- Multiple staff scheduling.
- Advanced financial analytics.
- Payroll.
- Inventory management.
- Online payment processing.
- Automated WhatsApp messaging.
- Automated SMS messaging.
- Real-time GPS tracking.
- Automatic route optimisation.
- Drag-and-drop website builder.
- AI chatbots.
- Customer accounts.

Prioritise a stable, polished and commercially presentable core product.

## 25. Development execution order

Implement the application in the following order:

1. Establish design tokens, typography and shared components.
2. Build the administration layout and responsive navigation.
3. Create shared data models and realistic mock data.
4. Build the overview dashboard.
5. Build enquiry management.
6. Build booking management.
7. Build the interactive calendar.
8. Build customer management.
9. Build services and pricing management.
10. Build availability and travel settings.
11. Implement scheduling and conflict-checking logic.
12. Build the complete customer booking experience.
13. Connect customer enquiries to the administration dashboard.
14. Build website management and the public website template.
15. Build notification and business settings interfaces.
16. Test the complete end-to-end workflow.
17. Refine visual consistency, accessibility and responsiveness.

Do not stop after creating the dashboard homepage.

Implement all core pages and connect their functionality.

## 26. Final quality requirements

Before considering the application complete:

- Review every page for visual consistency.
- Remove unnecessary decorative elements.
- Remove generic AI-generated interface patterns.
- Check all buttons and interactions.
- Verify service duration and pricing calculations.
- Verify ready-by scheduling calculations.
- Test booking conflict prevention.
- Test salon, mobile and hybrid appointment flows.
- Test group booking enquiries.
- Test manual booking creation.
- Test booking cancellation and rescheduling.
- Test desktop, tablet and mobile layouts.
- Check TypeScript errors.
- Check browser console errors.
- Check accessibility.
- Check empty and error states.
- Ensure all navigation routes work.

The final application should look and feel like a premium, professionally engineered booking management product that is ready to demonstrate to real bridal and makeup artists.

Build a product that business owners would genuinely want to use every day, not merely a visually impressive prototype.

Prioritise simplicity, usability, reliability and professional design above unnecessary features.

Start implementing the application now.

## 27. Performance and integrity

- Measure a production build with fictional data before changing performance-sensitive paths. Report immediate feedback, browser paint, server acknowledgement and delivery separately.
- Keep owner reads bounded and scoped to the authenticated query cache. Reconcile saved records directly and refresh only affected resources.
- Keep availability, booking confirmation, deposits and payments authoritative until the database commits. Preserve scheduling locks, overlap constraints and idempotent retries.
- Queue transactional email in the same database transaction as its business event. Perform delivery outside the foreground request.
- Protect the workflow with navigation, payload, concurrency and duplicate-request regression checks. Record actual timings, sample sizes and remaining bottlenecks in the [application performance review](docs/performance/APPLICATION_PERFORMANCE_REVIEW.md).
