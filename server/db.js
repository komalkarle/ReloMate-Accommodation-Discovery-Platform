import mongoose from "mongoose";
import "./config.js";

export async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is missing. Add it to backend/.env before starting Express."
    );
  }

  await mongoose.connect(uri);
}
