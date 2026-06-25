-- INDIPRINT SUPABASE BACKEND SCHEMA SETUP SCRIPT
-- Copy and run this script in your Supabase SQL Editor (https://supabase.com)
-- This will create the required tables, keys, and setup relationships for Shops, Services, Jobs, and Uploads.

-- 1. Drop existing tables if they exist to start fresh (WARNING: This deletes historic data)
DROP TABLE IF EXISTS uploads CASCADE;
DROP TABLE IF EXISTS jobs CASCADE;
DROP TABLE IF EXISTS services CASCADE;
DROP TABLE IF EXISTS shops CASCADE;

-- 2. Create 'shops' table
CREATE TABLE shops (
    id TEXT PRIMARY KEY,                       -- e.g. 'shop_a1b2c3d4'
    mobile TEXT UNIQUE NOT NULL,               -- Login key phone number
    shop_name TEXT NOT NULL,                   -- Print shop name
    password TEXT NOT NULL,                    -- Secure shop login password
    upi_id TEXT NOT NULL,                      -- Shop UPI ID for payments (e.g. merchant@ybl)
    require_prepayment BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 3. Create 'services' table
CREATE TABLE services (
    id TEXT PRIMARY KEY,                       -- e.g. 'svc_shopid_0'
    shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE NOT NULL,
    service_name TEXT NOT NULL,               -- internal identifier (e.g. 'b_w_print_a4')
    service_label TEXT NOT NULL,              -- display name (e.g. 'Black & White A4')
    price NUMERIC NOT NULL,                    -- Rate per sheet in INR
    enabled BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_shop_service UNIQUE (shop_id, service_name)
);

-- 4. Create 'jobs' table
CREATE TABLE jobs (
    id TEXT PRIMARY KEY,                       -- 6-digit ticket ID (e.g. '482931')
    shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE NOT NULL,
    customer_name TEXT NOT NULL,               -- Guest or custom customer name
    customer_mobile TEXT DEFAULT '',           -- Optional mobile number
    service_type TEXT NOT NULL,                -- 'pdf', 'image', 'passport'
    total_amount NUMERIC NOT NULL,             -- Total print queue billing amount
    status TEXT DEFAULT 'PENDING' NOT NULL,    -- 'PENDING', 'PROCESSING', 'PRINTED'
    payment_status TEXT DEFAULT 'PENDING' NOT NULL, -- 'PENDING', 'PAID'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 5. Create 'uploads' table (Attachments for jobs)
CREATE TABLE uploads (
    id TEXT PRIMARY KEY,                       -- e.g. 'upload_ticket_index'
    job_id TEXT REFERENCES jobs(id) ON DELETE CASCADE NOT NULL,
    file_name TEXT NOT NULL,                   -- Original customer filename
    file_type TEXT NOT NULL,                   -- MIME type (e.g. application/pdf)
    file_size INTEGER NOT NULL,                -- Size in bytes
    file_url TEXT NOT NULL,                    -- File download proxy route
    password TEXT,                             -- Optional document unlock password
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 6. Indexes for lighting fast queries & polling performance
CREATE INDEX idx_shops_mobile ON shops(mobile);
CREATE INDEX idx_services_shop_id ON services(shop_id);
CREATE INDEX idx_jobs_shop_id ON jobs(shop_id);
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_uploads_job_id ON uploads(job_id);

-- Enable public read/write access policies or disable RLS for direct API key client-server architecture
ALTER TABLE shops DISABLE ROW LEVEL SECURITY;
ALTER TABLE services DISABLE ROW LEVEL SECURITY;
ALTER TABLE jobs DISABLE ROW LEVEL SECURITY;
ALTER TABLE uploads DISABLE ROW LEVEL SECURITY;

-- Setup complete! You are ready to handle high-speed automated print queues on IndiPrint!
