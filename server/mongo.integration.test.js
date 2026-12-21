import assert from "node:assert/strict";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import { test } from "node:test";
import { promisify } from "node:util";
import { createApp } from "./app.js";
import { connectDatabase } from "./db.js";
import { Stay } from "./models/Stay.js";
import { User } from "./models/User.js";
import {
  buildSeedOperations,
  migrateLegacyListings,
  seedStays,
} from "./seedStays.js";

const scrypt = promisify(scryptCallback);

async function createLegacyPasswordHash(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

test(
  "MongoDB integration preserves listings and migrates role-based authentication",
  { skip: !process.env.MONGODB_TEST_URI },
  async () => {
    let server;

    try {
      await connectDatabase(process.env.MONGODB_TEST_URI);
      await mongoose.connection.dropDatabase();

      await Stay.createCollection();
      await Stay.createIndexes();
      const preRoleSeedRecords = buildSeedOperations().map((operation) => {
        const record = { ...operation.updateOne.update.$setOnInsert };
        delete record.ownerId;
        delete record.publicationStatus;
        return record;
      });
      await mongoose.connection.collection("stays").insertMany(preRoleSeedRecords);

      const migrationResult = await migrateLegacyListings();
      assert.equal(migrationResult.modifiedCount, 15);
      const firstSeed = await seedStays();
      assert.equal(firstSeed.upsertedCount, 0);
      assert.equal(await Stay.countDocuments(), 15);
      assert.equal(await Stay.countDocuments({ publicationStatus: "approved" }), 15);
      assert.equal(await Stay.countDocuments({ ownerId: { $ne: null } }), 0);

      const app = createApp();
      server = app.listen(0);
      await once(server, "listening");

      const url = `http://127.0.0.1:${server.address().port}`;
      const staysResponse = await fetch(`${url}/api/stays?city=Pune`);
      const stays = await staysResponse.json();
      assert.equal(staysResponse.status, 200);
      assert.equal(stays.length, 15);
      assert.equal(stays[0].monthly_rent, null);
      assert.equal(stays[0].latitude, null);

      await Stay.updateOne({ id: 1 }, { $set: { monthlyRent: 9000 } });
      const secondSeed = await seedStays();
      assert.equal(secondSeed.upsertedCount, 0);

      const budgetResponse = await fetch(`${url}/api/stays?max_rent=10000`);
      const budgetResults = await budgetResponse.json();
      assert.equal(budgetResults.length, 1);
      assert.equal(budgetResults[0].monthly_rent, 9000);
      assert.equal(budgetResults[0].publicationStatus, "approved");

      const unauthenticatedResponse = await fetch(`${url}/api/auth/me`);
      assert.equal(unauthenticatedResponse.status, 401);

      const registrationResponse = await fetch(`${url}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "ReloMate Tester",
          email: "tester@example.com",
          password: "safe-test-password",
        }),
      });
      assert.equal(registrationResponse.status, 201);
      const registrationData = await registrationResponse.json();
      assert.equal(registrationData.user.email, "tester@example.com");
      assert.equal(registrationData.user.role, "seeker");
      assert.equal("passwordHash" in registrationData.user, false);
      const setCookie = registrationResponse.headers.get("set-cookie");
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);
      const cookie = setCookie.split(";")[0];
      assert.equal(cookie.split("=")[1].split(".").length, 3);

      const storedUser = await mongoose.connection
        .collection("users")
        .findOne({ email: "tester@example.com" });
      assert.notEqual(storedUser.passwordHash, "safe-test-password");
      assert.match(storedUser.passwordHash, /^\$2[aby]\$12\$/);

      const sessionResponse = await fetch(`${url}/api/auth/me`, {
        headers: { cookie },
      });
      assert.equal(sessionResponse.status, 200);
      assert.deepEqual((await sessionResponse.json()).user, registrationData.user);

      const duplicateResponse = await fetch(`${url}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Another Name",
          email: "TESTER@example.com",
          password: "safe-test-password",
        }),
      });
      assert.equal(duplicateResponse.status, 409);

      const adminRegistrationResponse = await fetch(`${url}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Unapproved Admin",
          email: "unapproved-admin@example.com",
          password: "safe-test-password",
          role: "admin",
        }),
      });
      assert.equal(adminRegistrationResponse.status, 422);

      const ownerRegistrationResponse = await fetch(`${url}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Test Owner",
          email: "owner@example.com",
          password: "safe-test-password",
          role: "owner",
        }),
      });
      assert.equal(ownerRegistrationResponse.status, 201);
      const ownerRegistrationData = await ownerRegistrationResponse.json();
      assert.equal(ownerRegistrationData.user.role, "owner");
      const ownerCookie = ownerRegistrationResponse.headers.get("set-cookie").split(";")[0];

      const unauthenticatedOwnerListings = await fetch(`${url}/api/owner/listings`);
      assert.equal(unauthenticatedOwnerListings.status, 401);

      const seekerOwnerListings = await fetch(`${url}/api/owner/listings`, {
        headers: { cookie },
      });
      assert.equal(seekerOwnerListings.status, 403);

      const seekerCreateListing = await fetch(`${url}/api/owner/listings`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie,
        },
        body: JSON.stringify({}),
      });
      assert.equal(seekerCreateListing.status, 403);

      const becomeOwnerResponse = await fetch(`${url}/api/auth/become-owner`, {
        method: "POST",
        headers: { cookie },
      });
      assert.equal(becomeOwnerResponse.status, 200);
      assert.equal((await becomeOwnerResponse.json()).user.role, "owner");

      const updatedRoleResponse = await fetch(`${url}/api/auth/me`, {
        headers: { cookie },
      });
      assert.equal((await updatedRoleResponse.json()).user.role, "owner");

      const ownerListingResponse = await fetch(`${url}/api/owner/listings`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          propertyName: "Owner Submitted Test Hostel",
          city: "Pune",
          locality: "Shivajinagar",
          subLocality: "Model Colony",
          fullAddress: "1 Test Lane, Model Colony, Pune, Maharashtra",
          accommodationType: "Hostel",
          genderPreference: "Boys",
          monthlyRent: 12500,
          amenities: ["Wi-Fi", "Security"],
          sharingOptions: ["2 sharing"],
          images: [],
          ownerId: registrationData.user.id,
          publicationStatus: "approved",
          isVerified: true,
        }),
      });
      assert.equal(ownerListingResponse.status, 201);
      const ownerListing = await ownerListingResponse.json();
      assert.equal(ownerListing.publicationStatus, "pending");
      assert.equal(ownerListing.isVerified, false);
      assert.equal("ownerId" in ownerListing, false);
      const storedOwnerListing = await Stay.findOne({ id: ownerListing.id });
      assert.equal(String(storedOwnerListing.ownerId), ownerRegistrationData.user.id);
      assert.equal(storedOwnerListing.publicationStatus, "pending");

      const pendingVisitResponse = await fetch(`${url}/api/visits`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stay_id: ownerListing.id,
          name: "Test Visitor",
          phone: "1234567890",
        }),
      });
      assert.equal(pendingVisitResponse.status, 404);

      const ownListingsResponse = await fetch(`${url}/api/owner/listings`, {
        headers: { cookie: ownerCookie },
      });
      const ownListings = await ownListingsResponse.json();
      assert.equal(ownListingsResponse.status, 200);
      assert.equal(ownListings.length, 1);
      assert.equal(ownListings[0].id, ownerListing.id);

      const secondOwnerResponse = await fetch(`${url}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Second Owner",
          email: "second-owner@example.com",
          password: "safe-test-password",
          role: "owner",
        }),
      });
      assert.equal(secondOwnerResponse.status, 201);
      const secondOwnerCookie = secondOwnerResponse.headers.get("set-cookie").split(";")[0];
      const secondOwnerListingsResponse = await fetch(`${url}/api/owner/listings`, {
        headers: { cookie: secondOwnerCookie },
      });
      assert.deepEqual(await secondOwnerListingsResponse.json(), []);

      const publicListingsResponse = await fetch(`${url}/api/stays?city=Pune`);
      const publicListings = await publicListingsResponse.json();
      assert.equal(publicListingsResponse.status, 200);
      assert.equal(publicListings.length, 15);
      assert.equal(
        publicListings.some((listing) => listing.id === ownerListing.id),
        false
      );

      const invalidListingResponse = await fetch(`${url}/api/owner/listings`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({ propertyName: "Bad listing" }),
      });
      assert.equal(invalidListingResponse.status, 422);

      const incorrectPasswordResponse = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "tester@example.com",
          password: "incorrect-password",
        }),
      });
      assert.equal(incorrectPasswordResponse.status, 401);

      const loginResponse = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "TESTER@example.com",
          password: "safe-test-password",
        }),
      });
      assert.equal(loginResponse.status, 200);
      const loginCookie = loginResponse.headers.get("set-cookie").split(";")[0];

      await User.create({
        name: "Legacy User",
        email: "legacy@example.com",
        passwordHash: await createLegacyPasswordHash("legacy-password"),
      });
      const legacyLoginResponse = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "legacy@example.com",
          password: "legacy-password",
        }),
      });
      assert.equal(legacyLoginResponse.status, 200);
      const migratedUser = await User.findOne({ email: "legacy@example.com" })
        .select("+passwordHash");
      assert.match(migratedUser.passwordHash, /^\$2[aby]\$12\$/);

      const logoutResponse = await fetch(`${url}/api/auth/logout`, {
        method: "POST",
        headers: { cookie: loginCookie },
      });
      assert.equal(logoutResponse.status, 204);
      assert.match(logoutResponse.headers.get("set-cookie"), /Expires=/i);
      const loggedOutResponse = await fetch(`${url}/api/auth/me`, {
        headers: { cookie: loginCookie },
      });
      assert.equal(loggedOutResponse.status, 401);
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
      }
    }
  }
);
