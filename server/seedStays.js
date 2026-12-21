import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Stay } from "./models/Stay.js";

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const datasetPath = resolve(serverDirectory, "../scripts/data/shivajinagar.json");
const dataset = JSON.parse(readFileSync(datasetPath, "utf8"));

if (!Array.isArray(dataset)) {
  throw new Error("The Shivajinagar listings dataset must be a JSON array.");
}

export function buildSeedOperations(listings = dataset) {
  if (!Array.isArray(listings)) {
    throw new TypeError("Listings must be provided as an array.");
  }

  return listings.map((listing, index) => ({
    updateOne: {
      filter: { propertyName: listing.propertyName },
      update: {
        $setOnInsert: {
          ...listing,
          id: index + 1,
          ownerId: null,
          publicationStatus: "approved",
        },
      },
      upsert: true,
    },
  }));
}

export async function migrateLegacyListings(StayModel = Stay, listings = dataset) {
  const operations = listings.map((listing) => ({
    updateOne: {
      filter: {
        propertyName: listing.propertyName,
        publicationStatus: { $exists: false },
      },
      update: {
        $set: {
          ownerId: null,
          publicationStatus: "approved",
        },
      },
    },
  }));

  if (operations.length === 0) {
    return { modifiedCount: 0 };
  }

  return StayModel.bulkWrite(operations, { ordered: false });
}

export async function seedStays(StayModel = Stay, listings = dataset) {
  const operations = buildSeedOperations(listings);
  let result = { upsertedCount: 0 };
  if (operations.length > 0) {
    result = await StayModel.bulkWrite(operations, { ordered: false });
  }
  await migrateLegacyListings(StayModel, listings);
  return result;
}
