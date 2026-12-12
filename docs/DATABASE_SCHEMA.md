# Database schema

Neon migrations create a private `studio` schema for one deployment. The singleton business row stores settings, travel rules and published website data. Better Auth user, account, session and verification tables live in the same schema. The `artists` table authorizes an explicitly provisioned owner UUID. Customers, services, appointments, snapshots, activity, reservations and notifications have separate tables.

Schedule writes use a transaction-scoped advisory lock and an exclusion constraint on half-open UTC reservation ranges. Unique enquiry request IDs prevent duplicate enquiries. Confirmed appointments retain service and pricing snapshots.

The outbox and webhook tables track email events. The media uploads table tracks private Blob pathnames for scheduled cleanup. The application checks the published site or authenticated record before streaming a file. Auth and upload-tracking tables enable row-level security and revoke public access.

[Setup, migration and backup procedures](backend/DEPLOYMENT_GUIDE.md)
