// Client-side local storage simulated backend for static hosting (e.g., InfinityFree)

interface Service {
  id: string;
  service_name: string;
  service_label: string;
  price: number;
  enabled: boolean;
}

interface Shop {
  id: string;
  mobile: string;
  shop_name: string;
  password: string;
  upi_id: string;
  require_prepayment: boolean;
  services: Service[];
}

interface Upload {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_url: string;
  password?: string;
}

interface Job {
  id: string;
  shop_id: string;
  customer_name: string;
  customer_mobile: string;
  service_type: string;
  total_amount: number;
  status: 'PENDING' | 'PROCESSING' | 'PRINTED';
  payment_status: 'PENDING' | 'PAID';
  created_at: string;
  uploads: Upload[];
}

// ==========================================
// IndexedDB storage for large files (to avoid localStorage Quota limits)
// ==========================================
const DB_NAME = 'IndiPrintOfflineFilesDB';
const DB_VERSION = 1;
const STORE_NAME = 'files';

let dbInstance: IDBDatabase | null = null;

function getIDBDatabase(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event: any) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = (event: any) => {
        dbInstance = event.target.result;
        resolve(dbInstance!);
      };
      request.onerror = (event: any) => {
        reject(event.target.error || new Error('IndexedDB open error'));
      };
    } catch (e) {
      reject(e);
    }
  });
}

// In-memory cache fallback
const memoryFileCache = new Map<string, string>();

async function idbSet(key: string, value: string): Promise<void> {
  memoryFileCache.set(key, value);
  try {
    const db = await getIDBDatabase();
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('idbSet fallback to memory cache:', e);
  }
}

async function idbGet(key: string): Promise<string> {
  if (memoryFileCache.has(key)) {
    return memoryFileCache.get(key) || '';
  }
  try {
    const db = await getIDBDatabase();
    return new Promise<string>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => {
        const res = request.result || '';
        if (res) {
          memoryFileCache.set(key, res);
        }
        resolve(res);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('idbGet failed, using memory cache:', e);
    return memoryFileCache.get(key) || '';
  }
}

async function hydrateJob(job: Job): Promise<Job> {
  if (!job || !job.uploads) return job;
  const hydratedUploads = await Promise.all(job.uploads.map(async (upload) => {
    if (upload.file_url && upload.file_url.startsWith('idb://')) {
      const fileId = upload.file_url.substring(6);
      try {
        const base64 = await idbGet(fileId);
        return {
          ...upload,
          file_url: base64 || upload.file_url
        };
      } catch (err) {
        console.error('Error hydrating file content:', err);
      }
    }
    return upload;
  }));
  return {
    ...job,
    uploads: hydratedUploads
  };
}

async function hydrateJobs(jobs: Job[]): Promise<Job[]> {
  if (!Array.isArray(jobs)) return [];
  return Promise.all(jobs.map(job => hydrateJob(job)));
}

const DEFAULT_SERVICES = [
  { service_name: 'id_card_duplex', service_label: 'ID Card Booklet Front + Back', price: 10, enabled: true },
  { service_name: 'id_card_single', service_label: 'ID Card Single Side Front', price: 5, enabled: true },
  { service_name: 'b_w_print_a4', service_label: 'B&W Document A4 Print', price: 5, enabled: true },
  { service_name: 'color_print_a4', service_label: 'Color Document A4 Print', price: 15, enabled: true },
  { service_name: 'photo_print_4x6', service_label: 'Standard Photo Card 4x6"', price: 20, enabled: true },
  { service_name: 'photo_print_a4', service_label: 'Full Poster Print A4', price: 50, enabled: true },
  { service_name: 'passport_photo_set', service_label: 'Passport Photo Set Package (8 Pics)', price: 30, enabled: true }
];

// Helper functions for localStorage DB
function getLocalShops(): Shop[] {
  const data = localStorage.getItem('indiprint_shops');
  if (!data) {
    // Seed with a default demo shop so they can test immediately if needed
    const defaultShop: Shop = {
      id: 'shop_demo',
      mobile: '9876543210',
      shop_name: 'Demo Royal Xerox Store',
      password: 'demo',
      upi_id: 'demoprint@upi',
      require_prepayment: false,
      services: DEFAULT_SERVICES.map((s, idx) => ({ ...s, id: `svc_demo_${idx}` }))
    };
    localStorage.setItem('indiprint_shops', JSON.stringify([defaultShop]));
    return [defaultShop];
  }
  try {
    return JSON.parse(data);
  } catch {
    return [];
  }
}

function saveLocalShops(shops: Shop[]) {
  localStorage.setItem('indiprint_shops', JSON.stringify(shops));
}

function getLocalJobs(): Job[] {
  const data = localStorage.getItem('indiprint_jobs');
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch {
    return [];
  }
}

function saveLocalJobs(jobs: Job[]) {
  try {
    localStorage.setItem('indiprint_jobs', JSON.stringify(jobs));
  } catch (e: any) {
    if (e.name === 'QuotaExceededError' || e.code === 22) {
      console.warn('LocalStorage limit exceeded, pruning older jobs to free space...');
      // Keep only the most recent 10 jobs to stay well under any limits
      const prunedJobs = jobs.slice(-10);
      try {
        localStorage.setItem('indiprint_jobs', JSON.stringify(prunedJobs));
      } catch (err) {
        console.error('Failed to save even pruned jobs:', err);
        // Clear completely as a last resort
        localStorage.removeItem('indiprint_jobs');
      }
    } else {
      console.error('Error saving local jobs:', e);
    }
  }
}

// Check if we should force static local DB mode
const isLocalOrCloudRun = 
  window.location.hostname === 'localhost' || 
  window.location.hostname === '127.0.0.1' || 
  window.location.hostname.endsWith('.run.app');

let useLocalDbFallback = !isLocalOrCloudRun;

// Check backend status on load to set the mode automatically
async function checkBackendStatus() {
  if (!isLocalOrCloudRun) {
    useLocalDbFallback = true;
    return;
  }
  // On localhost or Cloud Run, always use the real server!
  useLocalDbFallback = false;
}

// Store the original fetch
const originalFetch = window.fetch;

// Initialize check
checkBackendStatus();

// Mock response creator
function createMockResponse(body: any, status: number = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

// Main custom fetch function to be imported explicitly
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;

  // If this is NOT an API call, let it go through
  if (!urlStr.includes('/api/')) {
    return originalFetch(input, init);
  }

  // If backend is running, try it first unless we are strictly in a static hosting like InfinityFree
  if (!useLocalDbFallback) {
    try {
      const response = await originalFetch(input, init);
      // If we got a gateway error, server is probably down, fallback
      if (response.status === 404 || response.status >= 500) {
        console.warn('Backend returned error status');
        if (!isLocalOrCloudRun) {
          useLocalDbFallback = true;
        } else {
          return response;
        }
      } else {
        return response;
      }
    } catch (err) {
      console.warn('Backend is unreachable');
      if (!isLocalOrCloudRun) {
        useLocalDbFallback = true;
      } else {
        throw err;
      }
    }
  }

  // Handle API request locally via simulated LocalStorage DB
  console.log(`[IndiPrint Offline Sandbox] Intercepted call to: ${urlStr}`);
  
  // Extract route path (e.g. /api/auth/login)
  const path = urlStr.split('/api/')[1] || '';
  const method = init?.method?.toUpperCase() || 'GET';
  const body = init?.body ? JSON.parse(init.body as string) : {};


  try {
    // 1. POST /api/auth/login
    if (path === 'auth/login' && method === 'POST') {
      const { mobile, password } = body;
      if (!mobile || !password) {
        return createMockResponse({ error: 'Please input both mobile and password.' }, 400);
      }
      const shops = getLocalShops();
      const shop = shops.find(s => s.mobile === mobile && s.password === password);
      if (!shop) {
        return createMockResponse({ error: 'Invalid store mobile or password.' }, 401);
      }
      return createMockResponse({ user: shop });
    }

    // 2. POST /api/auth/register
    if (path === 'auth/register' && method === 'POST') {
      const { mobile, shop_name, password, upi_id } = body;
      if (!mobile || !shop_name || !password || !upi_id) {
        return createMockResponse({ error: 'All parameters are required to create a store.' }, 400);
      }
      const shops = getLocalShops();
      if (shops.some(s => s.mobile === mobile)) {
        return createMockResponse({ error: 'A store with this mobile number is already registered.' }, 400);
      }

      const newShopId = 'shop_' + Math.random().toString(36).substr(2, 9);
      const newShop: Shop = {
        id: newShopId,
        mobile,
        shop_name,
        password,
        upi_id,
        require_prepayment: false,
        services: DEFAULT_SERVICES.map((s, idx) => ({ ...s, id: `svc_${newShopId}_${idx}` }))
      };

      shops.push(newShop);
      saveLocalShops(shops);
      return createMockResponse({ user: newShop }, 201);
    }

    // 3. GET /api/shop/:mobile
    if (path.startsWith('shop/')) {
      const mobileParam = path.split('shop/')[1] || '';
      const shops = getLocalShops();
      const shop = shops.find(s => s.mobile === mobileParam);
      if (!shop) {
        return createMockResponse({ error: 'Store could not be located. Double check the mobile number.' }, 404);
      }
      return createMockResponse(shop);
    }

    // 3.5 GET /api/shops
    if (path === 'shops' && method === 'GET') {
      const shops = getLocalShops();
      const shopsNoPwd = shops.map(({ password, ...user }) => user);
      return createMockResponse(shopsNoPwd);
    }

    // 4. GET /api/services/:shop_id
    if (path.startsWith('services/') && !path.includes('/update') && method === 'GET') {
      const shopId = path.split('services/')[1] || '';
      const shops = getLocalShops();
      const shop = shops.find(s => s.id === shopId);
      if (!shop) {
        return createMockResponse({ error: 'Store not found' }, 404);
      }
      return createMockResponse(shop.services);
    }

    // 5. POST /api/services/update
    if (path === 'services/update' && method === 'POST') {
      const { user_id, services } = body;
      if (!user_id || !Array.isArray(services)) {
        return createMockResponse({ error: 'Invalid services payload' }, 400);
      }
      const shops = getLocalShops();
      const shopIdx = shops.findIndex(s => s.id === user_id);
      if (shopIdx === -1) {
        return createMockResponse({ error: 'Store not found' }, 404);
      }

      shops[shopIdx].services = shops[shopIdx].services.map(cs => {
        const updated = services.find((s: any) => s.service_name === cs.service_name || s.id === cs.id);
        if (updated) {
          return {
            ...cs,
            price: Number(updated.price) || cs.price,
            enabled: updated.enabled !== undefined ? Boolean(updated.enabled) : cs.enabled
          };
        }
        return cs;
      });

      saveLocalShops(shops);
      return createMockResponse({ success: true, services: shops[shopIdx].services });
    }

    // 6. POST /api/jobs/submit
    if (path === 'jobs/submit' && method === 'POST') {
      const { shop_id, customer_name, customer_mobile, service_type, total_amount, payment_status, files } = body;
      if (!shop_id || !customer_name || !Array.isArray(files) || files.length === 0) {
        return createMockResponse({ error: 'Invalid upload queue payload. Document files and customer name are required.' }, 400);
      }

      const shops = getLocalShops();
      const shop = shops.find(s => s.id === shop_id);
      if (!shop) {
        return createMockResponse({ error: 'Target print shop not found.' }, 404);
      }

      const ticketId = Math.floor(100000 + Math.random() * 900000).toString();
      
      // Save base64 data to IndexedDB and store reference in localStorage
      const uploads: Upload[] = await Promise.all(files.map(async (file: any, index: number) => {
        const uploadId = `upload_${ticketId}_${index}`;
        const base64Data = file.base64Data || '';
        
        // Put in IndexedDB
        await idbSet(uploadId, base64Data);
        
        return {
          id: uploadId,
          file_name: file.name,
          file_type: file.type || 'application/octet-stream',
          file_size: file.size || 100000,
          // Use 'idb://' pointer
          file_url: `idb://${uploadId}`,
          password: file.password || undefined
        };
      }));

      const newJob: Job = {
        id: ticketId,
        shop_id,
        customer_name,
        customer_mobile: customer_mobile || '',
        service_type: service_type || 'document',
        total_amount: Number(total_amount) || 0,
        status: 'PENDING',
        payment_status: payment_status || 'PENDING',
        created_at: new Date().toISOString(),
        uploads
      };

      const jobs = getLocalJobs();
      jobs.push(newJob);
      saveLocalJobs(jobs);

      const hydratedJob = await hydrateJob(newJob);
      return createMockResponse({ job: hydratedJob }, 201);
    }

    // 7. GET /api/jobs/shop/:shop_id
    if (path.startsWith('jobs/shop/')) {
      const shopId = path.split('jobs/shop/')[1] || '';
      const jobs = getLocalJobs();
      const shopJobs = jobs
        .filter(j => j.shop_id === shopId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      
      const hydratedShopJobs = await hydrateJobs(shopJobs);
      return createMockResponse(hydratedShopJobs);
    }

    // 8. PATCH /api/jobs/:job_id
    if (path.startsWith('jobs/') && method === 'PATCH') {
      const jobId = path.split('jobs/')[1] || '';
      const { status, payment_status } = body;
      const jobs = getLocalJobs();
      const jobIdx = jobs.findIndex(j => j.id === jobId);
      if (jobIdx === -1) {
        return createMockResponse({ error: 'Job ticket not found' }, 404);
      }

      if (status) {
        jobs[jobIdx].status = status;
      }
      if (payment_status) {
        jobs[jobIdx].payment_status = payment_status;
      }

      saveLocalJobs(jobs);
      
      const hydratedJob = await hydrateJob(jobs[jobIdx]);
      return createMockResponse({ success: true, job: hydratedJob });
    }

    // 9. GET /api/jobs/agent-stream
    if (path.startsWith('jobs/agent-stream')) {
      // Extract shop_mobile from query string
      const searchParams = new URLSearchParams(urlStr.split('?')[1] || '');
      const shopMobile = searchParams.get('shop_mobile');
      if (!shopMobile) {
        return createMockResponse({ error: 'shop_mobile parameter is required for polling' }, 400);
      }

      const shops = getLocalShops();
      const shop = shops.find(s => s.mobile === shopMobile);
      if (!shop) {
        return createMockResponse({ error: 'Store not found' }, 404);
      }

      const jobs = getLocalJobs();
      const pendingJobs = jobs.filter(j => j.shop_id === shop.id && j.status === 'PENDING');
      
      const hydratedPendingJobs = await hydrateJobs(pendingJobs);
      return createMockResponse(hydratedPendingJobs);
    }

    // 10. GET /api/health
    if (path === 'health') {
      return createMockResponse({ status: 'ok' });
    }

    // Fallback for unhandled API calls
    return createMockResponse({ error: 'Not Found' }, 404);

  } catch (err: any) {
    console.error('Simulated local DB error:', err);
    return createMockResponse({ error: 'Internal sandbox database error: ' + err.message }, 500);
  }
}

// Safely register the global hook if possible, failing silently if read-only
try {
  Object.defineProperty(window, 'fetch', {
    value: apiFetch,
    writable: true,
    configurable: true
  });
} catch (e) {
  console.warn('Global window.fetch override via defineProperty failed, attempting direct assignment:', e);
  try {
    (window as any).fetch = apiFetch;
  } catch (err) {
    console.warn('Direct assignment to window.fetch failed. Make sure to use imported apiFetch explicitly:', err);
  }
}

