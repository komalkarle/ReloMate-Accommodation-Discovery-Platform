import mongoose from "mongoose";
import { connectDatabase } from "./db.js";
import { seedStays } from "./seedStays.js";

try {
  await connectDatabase();
  const result = await seedStays();
  console.log(`Seed complete: ${result.upsertedCount} new listings added.`);
} catch (error) {
  console.error("Could not seed listings. Check MongoDB configuration.");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
