
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Resolve project paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INPUT_FILE = path.join(
  __dirname,
  "data",
  "shivajinagar.json"
);

const OUTPUT_FILE = INPUT_FILE;

// Nominatim configuration
const NOMINATIM_URL =
  "https://nominatim.openstreetmap.org/search";

const USER_AGENT =
  "ReloMate/1.0 (contact: komalkarle192005@gmail.com)";

const REQUEST_DELAY = 1100;

// Pune approximate geographic boundaries
function isInPune(lat, lon) {
  return (
    lat >= 18.40 &&
    lat <= 18.65 &&
    lon >= 73.75 &&
    lon <= 74.00
  );
}

// Delay helper
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Keep track of request timing
let lastRequestTime = 0;

async function queryNominatim(query) {
  const elapsed = Date.now() - lastRequestTime;

  if (elapsed < REQUEST_DELAY) {
    await sleep(REQUEST_DELAY - elapsed);
  }

  lastRequestTime = Date.now();

  const url = new URL(NOMINATIM_URL);

  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("q", query);

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      console.error(
        `Nominatim error (${response.status}): ${query}`
      );

      return null;
    }

    const data = await response.json();

    if (!data.length) {
      return null;
    }

    const lat = Number(data[0].lat);
    const lon = Number(data[0].lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return null;
    }

    if (!isInPune(lat, lon)) {
      console.log(`Outside Pune: ${query}`);
      return null;
    }

    return {
      lat,
      lon,
      display: data[0].display_name,
    };
  } catch (error) {
    console.error(`Geocoding failed: ${query}`, error.message);
    return null;
  }
}

// Generate search queries for each property
// function getCandidates(item) {
//   const candidates = [
//     item.fullAddress,

//     item.propertyName
//       ? `${item.propertyName}, ${item.locality}, ${item.city}, Maharashtra, India`
//       : null,

//     item.subLocality
//       ? `${item.subLocality}, ${item.locality}, ${item.city}, Maharashtra, India`
//       : null,

//     `${item.locality}, ${item.city}, Maharashtra, India`,
//   ];

//   return [
//     ...new Set(
//       candidates
//         .filter(Boolean)
//         .map((query) => query.trim())
//         .filter((query) => query.length > 0)
//     ),
//   ];
// }
function getCandidates(item) {
  return [
    item.fullAddress,

    item.propertyName && item.fullAddress
      ? `${item.propertyName}, ${item.fullAddress}`
      : null,
  ]
    .filter(Boolean)
    .map((query) => query.trim());
}

// Geocode one property
async function geocodeItem(item) {
  const candidates = getCandidates(item);

  for (const query of candidates) {
    console.log(`Searching: ${query}`);

    const result = await queryNominatim(query);

    if (result) {
      return {
        ...result,
        matchedQuery: query,
      };
    }
  }

  return null;
}

// Main function
async function main() {
  console.log("Starting ReloMate geocoding...\n");

  if (!fs.existsSync(INPUT_FILE)) {
    console.error("Input JSON file not found:", INPUT_FILE);
    process.exit(1);
  }

  const listings = JSON.parse(
    fs.readFileSync(INPUT_FILE, "utf-8")
  );

  if (!Array.isArray(listings)) {
    console.error("Expected a JSON array of listings.");
    process.exit(1);
  }

  let successCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < listings.length; i++) {
    const item = listings[i];

    console.log(
      `\n[${i + 1}/${listings.length}] ${item.propertyName}`
    );

    // Skip listings that already have valid coordinates
    if (
      Number.isFinite(Number(item.latitude)) &&
      Number.isFinite(Number(item.longitude)) &&
      item.latitude !== null &&
      item.longitude !== null
    ) {
      console.log("Already has coordinates. Skipping.");
      skippedCount++;
      continue;
    }

    const result = await geocodeItem(item);

    if (result) {
      item.latitude = result.lat;
      item.longitude = result.lon;

      item.locationAccuracy =
        result.matchedQuery === item.fullAddress
          ? "address"
          : "approximate";

      console.log("Coordinates found:");
      console.log(`Latitude: ${result.lat}`);
      console.log(`Longitude: ${result.lon}`);
      console.log(`Matched address: ${result.display}`);

      successCount++;
    } else {
      item.latitude = null;
      item.longitude = null;

      console.log("No suitable location found.");
      failedCount++;
    }

    // Save progress after every listing
    fs.writeFileSync(
      OUTPUT_FILE,
      JSON.stringify(listings, null, 2),
      "utf-8"
    );
  }

  console.log("\n========== SUMMARY ==========");
  console.log(`Total listings: ${listings.length}`);
  console.log(`Successfully geocoded: ${successCount}`);
  console.log(`Failed: ${failedCount}`);
  console.log(`Skipped: ${skippedCount}`);
  console.log("==============================");

  console.log("\nUpdated JSON:", OUTPUT_FILE);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});