import app from "./app.js";
import { connectDatabase } from "./db.js";
import { migrateLegacyListings } from "./seedStays.js";

const port = Number(process.env.PORT) || 8001;

try {
  await connectDatabase();
  await migrateLegacyListings();
  app.listen(port, () => {
    console.log(`ReloMate Express API listening on http://localhost:${port}`);
  });
} catch (error) {
  console.error("Could not start Express. Check MongoDB configuration.");
  console.error(error.message);
  process.exitCode = 1;
}
