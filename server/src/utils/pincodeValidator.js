const PINCODE_CACHE = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000;

const CITY_ALIASES = {
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru urban', 'bangalore urban', 'bengaluru rural', 'bangalore rural'],
  mysuru: ['mysuru', 'mysore'],
  tumakuru: ['tumakuru', 'tumkur'],
  gurugram: ['gurugram', 'gurgaon'],
  mumbai: ['mumbai', 'bombay', 'mumbai suburban'],
  kolkata: ['kolkata', 'calcutta'],
  chennai: ['chennai', 'madras'],
  belagavi: ['belagavi', 'belgaum'],
  hubballi: ['hubballi', 'hubli', 'dharwad'],
  mangaluru: ['mangaluru', 'mangalore', 'dakshina kannada'],
  kalaburagi: ['kalaburagi', 'gulbarga'],
  shivamogga: ['shivamogga', 'shimoga'],
  vijayapura: ['vijayapura', 'bijapur'],
  ballari: ['ballari', 'bellary'],
  prayagraj: ['prayagraj', 'allahabad'],
  varanasi: ['varanasi', 'benares'],
  puducherry: ['puducherry', 'pondicherry'],
  thiruvananthapuram: ['thiruvananthapuram', 'trivandrum'],
  kochi: ['kochi', 'cochin', 'ernakulam'],
  visakhapatnam: ['visakhapatnam', 'vizag'],
  newdelhi: ['new delhi', 'delhi', 'central delhi', 'south delhi', 'north delhi', 'east delhi', 'west delhi']
};

// Offline fallback ranges (2-digit and 3-digit Indian Postal prefixes)
const PREFIX_2_STATE = {
  11: 'Delhi',
  12: 'Haryana', 13: 'Haryana',
  14: 'Punjab', 15: 'Punjab', 16: 'Chandigarh',
  17: 'Himachal Pradesh',
  18: 'Jammu and Kashmir', 19: 'Jammu and Kashmir',
  20: 'Uttar Pradesh', 21: 'Uttar Pradesh', 22: 'Uttar Pradesh', 23: 'Uttar Pradesh',
  24: 'Uttarakhand', 25: 'Uttar Pradesh', 26: 'Uttarakhand', 27: 'Uttar Pradesh', 28: 'Uttar Pradesh',
  30: 'Rajasthan', 31: 'Rajasthan', 32: 'Rajasthan', 33: 'Rajasthan', 34: 'Rajasthan',
  36: 'Gujarat', 37: 'Gujarat', 38: 'Gujarat', 39: 'Gujarat',
  40: 'Maharashtra', 41: 'Maharashtra', 42: 'Maharashtra', 43: 'Maharashtra', 44: 'Maharashtra',
  45: 'Madhya Pradesh', 46: 'Madhya Pradesh', 47: 'Madhya Pradesh', 48: 'Madhya Pradesh',
  49: 'Chhattisgarh',
  50: 'Telangana',
  51: 'Andhra Pradesh', 52: 'Andhra Pradesh', 53: 'Andhra Pradesh',
  56: 'Karnataka', 57: 'Karnataka', 58: 'Karnataka', 59: 'Karnataka',
  60: 'Tamil Nadu', 61: 'Tamil Nadu', 62: 'Tamil Nadu', 63: 'Tamil Nadu', 64: 'Tamil Nadu',
  67: 'Kerala', 68: 'Kerala', 69: 'Kerala',
  70: 'West Bengal', 71: 'West Bengal', 72: 'West Bengal', 73: 'West Bengal', 74: 'West Bengal',
  75: 'Odisha', 76: 'Odisha', 77: 'Odisha',
  78: 'Assam',
  79: 'North East',
  80: 'Bihar', 81: 'Bihar', 82: 'Jharkhand', 83: 'Jharkhand', 84: 'Bihar', 85: 'Bihar'
};

const PREFIX_3_DISTRICT = {
  110: { state: 'Delhi', district: 'New Delhi', city: 'New Delhi' },
  400: { state: 'Maharashtra', district: 'Mumbai', city: 'Mumbai' },
  411: { state: 'Maharashtra', district: 'Pune', city: 'Pune' },
  500: { state: 'Telangana', district: 'Hyderabad', city: 'Hyderabad' },
  560: { state: 'Karnataka', district: 'Bengaluru Urban', city: 'Bengaluru' },
  561: { state: 'Karnataka', district: 'Bengaluru Rural', city: 'Bengaluru Rural' },
  562: { state: 'Karnataka', district: 'Bengaluru Rural', city: 'Ramanagara' },
  563: { state: 'Karnataka', district: 'Kolar', city: 'Kolar' },
  570: { state: 'Karnataka', district: 'Mysuru', city: 'Mysuru' },
  571: { state: 'Karnataka', district: 'Mysuru', city: 'Mandya' },
  572: { state: 'Karnataka', district: 'Tumakuru', city: 'Tumakuru' },
  573: { state: 'Karnataka', district: 'Hassan', city: 'Hassan' },
  574: { state: 'Karnataka', district: 'Dakshina Kannada', city: 'Mangaluru' },
  575: { state: 'Karnataka', district: 'Dakshina Kannada', city: 'Mangaluru' },
  576: { state: 'Karnataka', district: 'Udupi', city: 'Udupi' },
  577: { state: 'Karnataka', district: 'Shivamogga', city: 'Shivamogga' },
  580: { state: 'Karnataka', district: 'Dharwad', city: 'Hubballi' },
  581: { state: 'Karnataka', district: 'Uttara Kannada', city: 'Karwar' },
  585: { state: 'Karnataka', district: 'Kalaburagi', city: 'Kalaburagi' },
  590: { state: 'Karnataka', district: 'Belagavi', city: 'Belagavi' },
  591: { state: 'Karnataka', district: 'Belagavi', city: 'Belagavi' },
  600: { state: 'Tamil Nadu', district: 'Chennai', city: 'Chennai' },
  700: { state: 'West Bengal', district: 'Kolkata', city: 'Kolkata' }
};

function normText(v) {
  return String(v || '').trim().toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function expandAliases(value) {
  const n = normText(value);
  if (!n) return [];
  const results = new Set([n]);
  for (const group of Object.values(CITY_ALIASES)) {
    if (group.some((item) => n.includes(item) || item.includes(n))) {
      group.forEach((item) => results.add(item));
    }
  }
  return Array.from(results);
}

function tokensMatch(a, b) {
  const al = expandAliases(a);
  const bl = expandAliases(b);
  if (al.length === 0 || bl.length === 0) return true;
  return al.some((x) => bl.some((y) => x === y || x.includes(y) || y.includes(x)));
}

async function lookupPincodeMetadata(pincode) {
  const clean = String(pincode || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(clean)) {
    return { found: false, formatError: 'Pincode must be a valid 6-digit Indian postal code (cannot start with 0).' };
  }

  const cached = PINCODE_CACHE.get(clean);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  // Tier 1: India Post API (3-second timeout)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(`https://api.postalpincode.in/pincode/${clean}`, { signal: controller.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      const first = Array.isArray(json) ? json[0] : null;
      if (first && first.Status === 'Success' && Array.isArray(first.PostOffice) && first.PostOffice.length > 0) {
        const po = first.PostOffice[0];
        const data = {
          found: true,
          source: 'INDIAPOST',
          matchedState: po.State || '',
          matchedDistrict: po.District || '',
          matchedCity: po.Block && po.Block !== 'NA' ? po.Block : (po.District || po.Division || ''),
          postOffices: first.PostOffice.map((p) => ({
            name: p.Name,
            district: p.District,
            state: p.State,
            block: p.Block
          }))
        };
        PINCODE_CACHE.set(clean, { ts: Date.now(), data });
        return data;
      }
      if (first && first.Status === 'Error') {
        return { found: false, notExists: true, message: `Pincode ${clean} does not exist in India Post directory.` };
      }
    }
  } catch {
    // Fall through to offline postal prefix lookup
  }

  // Tier 2: Offline fallback lookup
  const p3 = Number(clean.slice(0, 3));
  const p2 = Number(clean.slice(0, 2));
  const exact3 = PREFIX_3_DISTRICT[p3];
  const state2 = exact3?.state || PREFIX_2_STATE[p2] || '';
  if (state2) {
    const data = {
      found: true,
      source: 'OFFLINE_PREFIX',
      matchedState: state2,
      matchedDistrict: exact3?.district || '',
      matchedCity: exact3?.city || '',
      postOffices: []
    };
    PINCODE_CACHE.set(clean, { ts: Date.now(), data });
    return data;
  }

  return {
    found: false,
    notExists: true,
    message: `Pincode ${clean} is not a recognized Indian postal code.`
  };
}

async function verifyPincodeForLocation({ pincode, state, district, city }) {
  const cleanPin = String(pincode || '').replace(/\D/g, '');
  if (!cleanPin) {
    return { valid: true, matchedState: '', matchedDistrict: '', matchedCity: '', postOffices: [], message: '' };
  }

  const meta = await lookupPincodeMetadata(cleanPin);
  if (!meta.found) {
    return {
      valid: false,
      matchedState: '',
      matchedDistrict: '',
      matchedCity: '',
      postOffices: [],
      message: meta.formatError || meta.message || `Invalid pincode ${cleanPin}.`
    };
  }

  const locationDesc = [meta.matchedCity || meta.matchedDistrict, meta.matchedState].filter(Boolean).join(', ');

  if (state && String(state).trim() && meta.matchedState && !tokensMatch(state, meta.matchedState)) {
    return {
      valid: false,
      matchedState: meta.matchedState,
      matchedDistrict: meta.matchedDistrict,
      matchedCity: meta.matchedCity,
      postOffices: meta.postOffices || [],
      message: `Pincode ${cleanPin} belongs to ${locationDesc} and does not match State "${state}".`
    };
  }

  const targetPlace = String(district || city || '').trim();
  if (targetPlace && (meta.matchedDistrict || meta.matchedCity)) {
    const matchesDistrict = meta.matchedDistrict ? tokensMatch(targetPlace, meta.matchedDistrict) : false;
    const matchesCity = meta.matchedCity ? tokensMatch(targetPlace, meta.matchedCity) : false;
    const matchesAnyPo = (meta.postOffices || []).some(
      (po) => tokensMatch(targetPlace, po.name) || tokensMatch(targetPlace, po.district) || tokensMatch(targetPlace, po.block)
    );
    if (!matchesDistrict && !matchesCity && !matchesAnyPo) {
      return {
        valid: false,
        matchedState: meta.matchedState,
        matchedDistrict: meta.matchedDistrict,
        matchedCity: meta.matchedCity,
        postOffices: meta.postOffices || [],
        message: `Pincode ${cleanPin} belongs to ${locationDesc} and does not match ${city || district}${state ? `, ${state}` : ''}.`
      };
    }
  }

  return {
    valid: true,
    matchedState: meta.matchedState,
    matchedDistrict: meta.matchedDistrict,
    matchedCity: meta.matchedCity,
    postOffices: meta.postOffices || [],
    message: `Verified: ${locationDesc}`
  };
}

module.exports = {
  lookupPincodeMetadata,
  verifyPincodeForLocation
};
