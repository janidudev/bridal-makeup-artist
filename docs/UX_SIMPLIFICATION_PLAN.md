# UX simplification plan

The audit covers the administration shell, overview, enquiries and bookings, calendar and its dialogs, customers, services, availability, travel, website editing, notifications, account pages, and the public website and enquiry flow.

| Priority | Area | Current friction | Recommendation and disposition |
| --- | --- | --- | --- |
| 1 | Navigation | Sidebar shortcuts duplicate list and edit destinations. Travel has its own page. | Consolidate into Workspace and Business links. Keep detail URLs and redirect legacy travel and status URLs. |
| 1 | Enquiries and bookings | Status, scope, service category and location compete for attention. Detailed columns make lists harder to scan. | Replace common status controls with linked tabs. Keep search and date filters. Show customer, service, date, value and status. |
| 1 | Booking editor | Automatic values and exceptions are presented at the same level as operational inputs. The calendar drawer repeats the full-page layout. | Retain the scheduling engine. Keep customer, location, timing and services prominent. Put overrides behind disclosure and move drawer submission to a stable footer. |
| 1 | Availability and travel | Working hours, special dates and technical limits compete for attention. | Consolidate into Working hours, Days off, Travel preferences and Advanced booking rules. Preserve separate buffer values. |
| 2 | Services | Configuration and metadata compete with price and duration. | Keep service basics visible and place capacity, preparation, category and media under additional settings. |
| 2 | Website | All content, media and policy controls appear on one long screen. | Keep a single draft and publish action across five sections. Reuse media validation and expose the colour value. |
| 2 | Customers and notifications | Customer history is useful, while dashboard notices and profile navigation already cover routine access. | Retain contact history, customer linking and notifications. Prioritise contact, next appointment and history. |
| 2 | Overview | Charts and period comparisons compete with the next action. | Retain the approved layout and put actionable enquiries, schedule and upcoming bookings first. |
| 2 | Calendar | Detailed logistics can dominate operational views. | Keep the ReUI grid and group or disclose logistics while retaining reserved time and conflict checks. |
| 2 | Public enquiry | Some optional event and inspiration questions compete with the required contact fields. | Keep estimates, service groups and optional photos. Show event-specific questions only when relevant and explain confirmation clearly. |
| 3 | General settings and account | Region, currency and policy configuration complicate first use. | Disclose regional options. Retain authentication, publishing, password recovery and data access boundaries. |

Baseline structure from the existing source shows six parallel list filters before scope, a single website form, and a separate travel page. Measure browser workflows after implementation and report any scenarios still pending.

## Workflow checks

| Workflow | Before and after |
| --- | --- |
| Find new enquiries | Open the sidebar shortcuts or use a filter. The route now offers a New tab directly above the list and shows the matching count. |
| Create a studio booking | The original form showed 11 inputs before selecting a service. The updated form shows 7. The recorded browser run used 6 actions after opening the form: select customer, enter date and time, select and add the service, then save. |
| Create a mobile or bridal group booking | Enter the mobile address when relevant. Select a ready-by time and quantities to calculate the start time automatically. Create or link the customer in the same save if needed. |
| Create a calendar booking | Choose a slot, fill the customer and service, and save from the fixed footer. The selected time and viewing context carry through. |
| Update working hours and travel | The previous route split these changes across two pages. Working hours and travel now share one Availability draft and one save. |
| Publish a portfolio change | Switch to Portfolio, choose an image, check the preview and alt text, then publish. Draft edits in the other sections are included in the same publish. |

Field counts use the default studio booking layout. Browser timings measure automated interactions and do not establish how quickly a first-time artist completes the workflow. Hosted Supabase access and a moderated artist usability test are pending.
