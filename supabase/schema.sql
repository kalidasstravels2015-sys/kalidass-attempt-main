-- Kalidass Travels — Supabase Free Tier Schema ($0/month)
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query.
-- Keeps Live Dispatch (operator bookings & drivers) strictly separate from R&D (website clicks, quotes, leads, AI chat).

-- ============================================================
-- 1. LIVE DISPATCH TABLES (Admin Operations Only)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.dispatch_trips (
  id TEXT PRIMARY KEY,
  manifest_status TEXT NOT NULL DEFAULT 'Confirmed',
  pickup_date TEXT DEFAULT '',
  customer_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  driver_name TEXT DEFAULT '',
  vehicle_number TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispatch_trips_status ON public.dispatch_trips (manifest_status);
CREATE INDEX IF NOT EXISTS idx_dispatch_trips_pickup_date ON public.dispatch_trips (pickup_date);
CREATE INDEX IF NOT EXISTS idx_dispatch_trips_updated_at ON public.dispatch_trips (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.dispatch_drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  category TEXT DEFAULT '',
  vehicle TEXT DEFAULT '',
  plate TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispatch_drivers_phone ON public.dispatch_drivers (phone);

-- ============================================================
-- 2. R&D / ANALYTICS TABLES (Separate from Live Dispatch)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.rd_calculations (
  id BIGSERIAL PRIMARY KEY,
  quote_id TEXT NOT NULL,
  source_page TEXT DEFAULT '',
  calculator_engine TEXT DEFAULT '',
  trip_type TEXT DEFAULT '',
  pickup TEXT DEFAULT '',
  drop_location TEXT DEFAULT '',
  vehicle TEXT DEFAULT '',
  distance_km TEXT DEFAULT '',
  estimated_fare NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'Rate Locked',
  guest_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rd_calculations_quote_id ON public.rd_calculations (quote_id);
CREATE INDEX IF NOT EXISTS idx_rd_calculations_created_at ON public.rd_calculations (created_at DESC);

CREATE TABLE IF NOT EXISTS public.rd_driver_leads (
  id BIGSERIAL PRIMARY KEY,
  lead_id TEXT UNIQUE NOT NULL,
  name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  category TEXT DEFAULT 'Attach Car',
  car_count TEXT DEFAULT '1 Car',
  cars TEXT DEFAULT '',
  license_type TEXT DEFAULT '',
  experience TEXT DEFAULT '',
  city TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  status TEXT DEFAULT 'Pending',
  has_dl_photo BOOLEAN DEFAULT FALSE,
  has_rc_photo BOOLEAN DEFAULT FALSE,
  drive_folder_url TEXT DEFAULT '',
  dl_photo_url TEXT DEFAULT '',
  rc_photo_url TEXT DEFAULT '',
  car_photo_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe idempotent upgrades for existing rd_driver_leads tables
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS pincode TEXT DEFAULT '';
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Pending';
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS drive_folder_url TEXT DEFAULT '';
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS dl_photo_url TEXT DEFAULT '';
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS rc_photo_url TEXT DEFAULT '';
ALTER TABLE public.rd_driver_leads ADD COLUMN IF NOT EXISTS car_photo_url TEXT DEFAULT '';

-- Public Storage bucket for Driver Documents (DL, RC Book, Car Front photos)
INSERT INTO storage.buckets (id, name, public)
VALUES ('driver-docs', 'driver-docs', true)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_rd_driver_leads_phone ON public.rd_driver_leads (phone);
CREATE INDEX IF NOT EXISTS idx_rd_driver_leads_created_at ON public.rd_driver_leads (created_at DESC);

CREATE TABLE IF NOT EXISTS public.rd_ai_chat_queries (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT DEFAULT '',
  source_page TEXT DEFAULT '',
  user_query TEXT NOT NULL,
  ai_reply TEXT DEFAULT '',
  intent TEXT DEFAULT 'General Inquiry',
  contact TEXT DEFAULT 'None',
  engine TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rd_ai_chat_created_at ON public.rd_ai_chat_queries (created_at DESC);

-- Daily quotation sequence counter (replaces Google Sheets sequence lookup)
CREATE TABLE IF NOT EXISTS public.rd_quote_sequences (
  date_code TEXT PRIMARY KEY,
  last_seq INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 3. SECURITY (RLS enabled; server-side Cloudflare Functions use SERVICE_ROLE_KEY)
-- ============================================================

ALTER TABLE public.dispatch_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rd_calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rd_driver_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rd_ai_chat_queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rd_quote_sequences ENABLE ROW LEVEL SECURITY;
