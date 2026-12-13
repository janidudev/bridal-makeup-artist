alter table studio.appointments drop constraint appointments_status_check;
alter table studio.appointments add constraint appointments_status_check check (
  (kind = 'enquiries' and status in ('New', 'Under review', 'Awaiting response', 'Approved', 'Accepted', 'Declined', 'Cancelled'))
  or (kind = 'bookings' and status in ('Confirmed', 'Completed', 'Cancelled'))
);
