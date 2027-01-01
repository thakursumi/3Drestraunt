CREATE TABLE service (
  id TEXT PRIMARY KEY NOT NULL,
  guest TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('table','private','pickup')),
  day TEXT NOT NULL,
  start INTEGER NOT NULL,
  finish INTEGER NOT NULL,
  units INTEGER NOT NULL,
  party INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  notes TEXT NOT NULL,
  basket TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  tax INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX service_time ON service(day,start,finish,status);
--> statement-breakpoint
CREATE INDEX service_owner ON service(guest,day,start);
