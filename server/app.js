import cors from "cors";
import express from "express";
import "./config.js";
import {
  createAuthHandlers,
  createRequireAuth,
  publicUser,
  requireRole,
} from "./auth.js";
import { Counter } from "./models/Counter.js";
import { Session } from "./models/Session.js";
import { Stay } from "./models/Stay.js";
import { User } from "./models/User.js";

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toApiStay(record) {
  const data = typeof record.toObject === "function" ? record.toObject() : record;
  const { _id, __v, ownerId, ...stay } = data;
  return {
    ...stay,
    name: stay.propertyName,
    area: stay.subLocality
      ? `${stay.locality}, ${stay.subLocality}`
      : stay.locality,
    kind: stay.accommodationType,
    monthly_rent: stay.monthlyRent,
    amenities: Array.isArray(stay.amenities) ? stay.amenities : [],
  };
}

function validStringArray(value, { maximumItems, maximumLength }) {
  return (
    Array.isArray(value) &&
    value.length <= maximumItems &&
    value.every(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        item.trim().length <= maximumLength
    )
  );
}

async function allocateStayId(StayModel, CounterModel) {
  const highestStay = await StayModel.findOne()
    .sort({ id: -1 })
    .select("id")
    .lean();
  await CounterModel.updateOne(
    { _id: "stays" },
    { $max: { value: highestStay?.id || 0 } },
    { upsert: true }
  );
  const counter = await CounterModel.findOneAndUpdate(
    { _id: "stays" },
    { $inc: { value: 1 } },
    { returnDocument: "after", upsert: true }
  );
  return counter.value;
}

export function createApp({
  StayModel = Stay,
  UserModel = User,
  SessionModel = Session,
  CounterModel = Counter,
  fetchImpl = fetch,
} = {}) {
  const app = express();

  app.use(
    cors({
      origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
      credentials: true,
    })
  );
  app.use(express.json());

  const auth = createAuthHandlers({ UserModel, SessionModel });
  const requireAuth = createRequireAuth({ UserModel, SessionModel });
  const requireOwner = requireRole("owner");

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.post("/api/auth/register", auth.register);
  app.post("/api/auth/login", auth.login);
  app.get("/api/auth/me", requireAuth, auth.me);
  app.post("/api/auth/logout", auth.logout);
  app.post("/api/auth/become-owner", requireAuth, async (request, response, next) => {
    if (request.authUser.role === "owner") {
      return response.json({ user: request.authUser });
    }
    if (request.authUser.role !== "seeker") {
      return response.status(403).json({ detail: "Only seeker accounts can switch to owner mode." });
    }

    try {
      const user = await UserModel.findById(request.authUser.id);
      if (!user) {
        return response.status(404).json({ detail: "Account not found." });
      }
      user.role = "owner";
      await user.save();
      return response.json({ user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/owner/listings", requireAuth, requireOwner, async (request, response, next) => {
    try {
      const listings = await StayModel.find({ ownerId: request.authUser.id })
        .sort({ createdAt: -1 })
        .lean();
      return response.json(listings.map(toApiStay));
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/owner/listings", requireAuth, requireOwner, async (request, response, next) => {
    const body = request.body || {};
    const propertyName = typeof body.propertyName === "string" ? body.propertyName.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const locality = typeof body.locality === "string" ? body.locality.trim() : "";
    const subLocality =
      typeof body.subLocality === "string" ? body.subLocality.trim() : "";
    const fullAddress = typeof body.fullAddress === "string" ? body.fullAddress.trim() : "";
    const accommodationType = body.accommodationType;
    const genderPreference = body.genderPreference;
    const monthlyRent =
      typeof body.monthlyRent === "string" && body.monthlyRent.trim()
        ? Number(body.monthlyRent)
        : body.monthlyRent;
    const amenities = body.amenities === undefined ? [] : body.amenities;
    const sharingOptions = body.sharingOptions === undefined ? [] : body.sharingOptions;
    const images = body.images === undefined ? [] : body.images;
    const foodAvailability = body.foodAvailability ?? null;
    const contactNumber = body.contactNumber ?? null;

    const validImages =
      Array.isArray(images) &&
      images.length <= 8 &&
      images.every((image) => {
        if (typeof image !== "string" || image.length > 2048) return false;
        try {
          return ["http:", "https:"].includes(new URL(image).protocol);
        } catch {
          return false;
        }
      });
    const validOptionalText = (value, maximumLength) =>
      value === null ||
      (typeof value === "string" && value.trim().length <= maximumLength);

    if (
      propertyName.length < 3 ||
      propertyName.length > 120 ||
      city.length < 2 ||
      city.length > 80 ||
      locality.length < 2 ||
      locality.length > 80 ||
      (body.subLocality !== undefined &&
        body.subLocality !== null &&
        typeof body.subLocality !== "string") ||
      subLocality.length > 100 ||
      fullAddress.length < 5 ||
      fullAddress.length > 300 ||
      !["PG", "Hostel", "PG/Hostel"].includes(accommodationType) ||
      !["Boys", "Girls", "Co-ed"].includes(genderPreference) ||
      !Number.isSafeInteger(monthlyRent) ||
      monthlyRent <= 0 ||
      !validStringArray(amenities, { maximumItems: 30, maximumLength: 60 }) ||
      !validStringArray(sharingOptions, { maximumItems: 10, maximumLength: 60 }) ||
      !validImages ||
      !validOptionalText(foodAvailability, 100) ||
      !validOptionalText(contactNumber, 40)
    ) {
      return response
        .status(422)
        .json({ detail: "Please provide valid property details." });
    }

    try {
      const id = await allocateStayId(StayModel, CounterModel);
      const stay = await StayModel.create({
        id,
        propertyName,
        city,
        locality,
        subLocality: subLocality || null,
        fullAddress,
        accommodationType,
        genderPreference,
        monthlyRent,
        sharingOptions: sharingOptions.map((option) => option.trim()),
        amenities: amenities.map((amenity) => amenity.trim()),
        images,
        foodAvailability:
          typeof foodAvailability === "string"
            ? foodAvailability.trim() || null
            : null,
        contactNumber:
          typeof contactNumber === "string" ? contactNumber.trim() || null : null,
        rating: null,
        reviewCount: null,
        latitude: null,
        longitude: null,
        listingSource: "Owner submission",
        isVerified: false,
        locationAccuracy: null,
        ownerId: request.authUser.id,
        publicationStatus: "pending",
      });
      return response.status(201).json(toApiStay(stay));
    } catch (error) {
      if (error.code === 11000) {
        return response
          .status(409)
          .json({ detail: "A listing with this property name already exists." });
      }
      if (error.name === "ValidationError") {
        return response.status(422).json({ detail: "Please provide valid property details." });
      }
      return next(error);
    }
  });

  app.get("/api/stays", async (request, response, next) => {
    const { city, max_rent: maxRentValue } = request.query;
    const filters = { publicationStatus: "approved" };

    if (city !== undefined) {
      if (typeof city !== "string") {
        return response.status(422).json({ detail: "city must be a string" });
      }

      filters.city = { $regex: escapeRegExp(city), $options: "i" };
    }

    if (maxRentValue !== undefined) {
      const maxRent = Number(maxRentValue);

      if (!Number.isSafeInteger(maxRent)) {
        return response
          .status(422)
          .json({ detail: "max_rent must be an integer" });
      }

      filters.monthlyRent = { $ne: null, $lte: maxRent };
    }

    try {
      const results = await StayModel.find(filters).sort({ id: 1 }).lean();
      return response.json(results.map(toApiStay));
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/nearby-stays", async (request, response, next) => {
    const latitude = Number(request.query.lat);
    const longitude = Number(request.query.lng);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return response
        .status(422)
        .json({ detail: "lat and lng must be valid coordinates" });
    }

    const apiKey = process.env.TOMTOM_API_KEY;
    if (!apiKey) {
      return response.status(503).json({
        detail:
          "TomTom is not configured. Add TOMTOM_API_KEY to backend/.env.",
      });
    }

    const params = new URLSearchParams({
      key: apiKey,
      lat: String(latitude),
      lon: String(longitude),
      radius: "5000",
      limit: "12",
      countrySet: "IN",
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const tomtomResponse = await fetchImpl(
        `https://api.tomtom.com/search/2/poiSearch/hostel%20PG.json?${params}`,
        { signal: controller.signal }
      );
      const responseText = await tomtomResponse.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (error) {
        if (!tomtomResponse.ok) {
          return response.status(502).json({
            detail: `TomTom search error (${tomtomResponse.status}): ${responseText || "TomTom search failed."}`,
          });
        }
        return next(error);
      }

      if (!tomtomResponse.ok) {
        const description =
          data?.detailedError?.description || "TomTom search failed.";
        return response.status(502).json({
          detail: `TomTom search error (${tomtomResponse.status}): ${description}`,
        });
      }

      const places = (data.results || []).map((place) => {
        const poi = place.poi || {};
        const address = place.address || {};
        const position = place.position || {};
        const mapQuery =
          position.lat !== undefined && position.lon !== undefined
            ? `${position.lat},${position.lon}`
            : address.freeformAddress || "";

        return {
          id: place.id,
          name: poi.name || "Stay",
          address: address.freeformAddress || "Address unavailable",
          rating: null,
          reviewCount: null,
          phone: poi.phone || null,
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`,
          photo: null,
        };
      });

      return response.json({ places });
    } catch (error) {
      if (error.name === "AbortError") {
        return response.status(502).json({ detail: "TomTom search timed out." });
      }
      return next(error);
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post("/api/visits", async (request, response, next) => {
    const { stay_id: stayId, name, phone } = request.body || {};

    if (
      !Number.isInteger(stayId) ||
      typeof name !== "string" ||
      name.length < 2 ||
      typeof phone !== "string" ||
      phone.length < 8
    ) {
      return response.status(422).json({
        detail:
          "stay_id must be an integer, name must be at least 2 characters, and phone must be at least 8 characters",
      });
    }

    try {
      const stayExists = await StayModel.exists({
        id: stayId,
        publicationStatus: "approved",
      });
      if (!stayExists) {
        return response.status(404).json({ detail: "Stay not found" });
      }

      return response
        .status(201)
        .json({ message: "Visit request received", stay_id: stayId });
    } catch (error) {
      return next(error);
    }
  });

  app.use((_request, response) => {
    response.status(404).json({ detail: "Not found" });
  });

  app.use((error, _request, response, _next) => {
    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 500;
    if (status === 500) {
      console.error("ReloMate API error:", error);
    }
    const detail =
      status === 400 ? "Invalid request body" : "Internal server error";
    response.status(status).json({ detail });
  });

  return app;
}

export default createApp();
