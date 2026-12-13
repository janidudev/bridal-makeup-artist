begin;

create index appointments_active_booking_day
  on studio.appointments ((data->>'day'))
  where kind='bookings' and status in ('Confirmed','Completed');

commit;
