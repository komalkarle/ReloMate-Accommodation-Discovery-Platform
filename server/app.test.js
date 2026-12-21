import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { dirname, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { requireRole } from "./auth.js";
import { Stay } from "./models/Stay.js";
import { User } from "./models/User.js";
import { buildSeedOperations } from "./seedStays.js";

let server;
let baseUrl;
const testDirectory = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(
    resolve(testDirectory, "../scripts/data/shivajinagar.json"),
    "utf8"
  )
);
const testStays = dataset.map((stay, index) => ({
  ...stay,
  id: index + 1,
  ownerId: null,
  publicationStatus: "approved",
}));
const filtersSeen = [];
const testStayModel = {
  find(filters) {
    filtersSeen.push(filters);
    return {
      sort() {
        return this;
      },
      async lean() {
        let results = testStays;
        if (filters.publicationStatus) {
          results = results.filter(
            (stay) => stay.publicationStatus === filters.publicationStatus
          );
        }
        if (filters.city) {
          const cityPattern = new RegExp(
            filters.city.$regex,
            filters.city.$options
          );
          results = results.filter((stay) => cityPattern.test(stay.city));
        }
        if (filters.monthlyRent) {
          results = results.filter(
            (stay) =>
              stay.monthlyRent !== null &&
              stay.monthlyRent <= filters.monthlyRent.$lte
          );
        }
        return results;
      },
    };
  },
  async exists({ id, publicationStatus }) {
    return testStays.some(
      (stay) =>
        stay.id === id &&
        (!publicationStatus || stay.publicationStatus === publicationStatus)
    )
      ? { id }
      : null;
  },
};

before(async () => {
  const app = createApp({ StayModel: testStayModel });
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("health endpoint returns the API status", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("local frontend can make credentialed authentication requests", async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    method: "OPTIONS",
    headers: {
      origin: "http://127.0.0.1:5173",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "http://127.0.0.1:5173"
  );
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
});

test("user schema defaults new accounts to active seekers", async () => {
  const user = new User({
    name: "Test Seeker",
    email: "seeker@example.com",
    passwordHash: "test-hash",
  });

  await user.validate();
  assert.equal(user.role, "seeker");
  assert.equal(user.status, "active");
});

test("role guard rejects missing and insufficient roles", () => {
  let statusCode;
  let responseBody;
  let nextCalled = false;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  requireRole("admin")({ authUser: { role: "owner" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);
  assert.match(responseBody.detail, /permission/);

  requireRole("owner")({ authUser: { role: "owner" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("stay endpoint returns the Pune dataset and preserves property details", async () => {
  const response = await fetch(`${baseUrl}/api/stays?city=Pune`);
  const stays = await response.json();

  assert.equal(response.status, 200);
  assert.equal(stays.length, 15);
  assert.equal(stays[0].name, stays[0].propertyName);
  assert.equal(stays[0].city, "Pune");
  assert.equal(stays[0].monthly_rent, null);
  assert.equal(stays[0].latitude, null);
  assert.equal(stays[0].images.length, 0);
  assert.deepEqual(filtersSeen.at(-1), {
    publicationStatus: "approved",
    city: { $regex: "Pune", $options: "i" },
  });
});

test("budget filter excludes listings whose rent is unknown", async () => {
  const response = await fetch(`${baseUrl}/api/stays?max_rent=10000`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
  assert.deepEqual(filtersSeen.at(-1), {
    publicationStatus: "approved",
    monthlyRent: { $ne: null, $lte: 10000 },
  });
});

test("invalid stay query values return a validation error", async () => {
  const response = await fetch(`${baseUrl}/api/stays?max_rent=unknown`);
  assert.equal(response.status, 422);
});

test("visit endpoint validates requests and accepts a known listing", async () => {
  const invalidResponse = await fetch(`${baseUrl}/api/visits`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ stay_id: 1, name: "A", phone: "123" }),
  });
  assert.equal(invalidResponse.status, 422);

  const validResponse = await fetch(`${baseUrl}/api/visits`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ stay_id: 1, name: "Asha", phone: "12345678" }),
  });
  assert.equal(validResponse.status, 201);
  assert.deepEqual(await validResponse.json(), {
    message: "Visit request received",
    stay_id: 1,
  });
});

test("malformed JSON receives a client error", async () => {
  const response = await fetch(`${baseUrl}/api/visits`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"stay_id":',
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { detail: "Invalid request body" });
});

test("nearby endpoint reports missing TomTom configuration", async () => {
  const previousKey = process.env.TOMTOM_API_KEY;
  delete process.env.TOMTOM_API_KEY;

  try {
    const response = await fetch(
      `${baseUrl}/api/nearby-stays?lat=18.52&lng=73.85`
    );
    assert.equal(response.status, 503);
  } finally {
    if (previousKey !== undefined) {
      process.env.TOMTOM_API_KEY = previousKey;
    }
  }
});

test("nearby endpoint reports non-JSON TomTom errors as a gateway error", async () => {
  const previousKey = process.env.TOMTOM_API_KEY;
  process.env.TOMTOM_API_KEY = "test-key";
  const app = createApp({
    StayModel: testStayModel,
    fetchImpl: async () => new Response("Service unavailable", { status: 503 }),
  });
  const nearbyServer = app.listen(0);
  await once(nearbyServer, "listening");

  try {
    const response = await fetch(
      `http://127.0.0.1:${nearbyServer.address().port}/api/nearby-stays?lat=18.52&lng=73.85`
    );
    assert.equal(response.status, 502);
    assert.match((await response.json()).detail, /Service unavailable/);
  } finally {
    await new Promise((resolve, reject) => {
      nearbyServer.close((error) => (error ? reject(error) : resolve()));
    });
    if (previousKey === undefined) {
      delete process.env.TOMTOM_API_KEY;
    } else {
      process.env.TOMTOM_API_KEY = previousKey;
    }
  }
});

test("seed operations insert source data once without overwriting existing records", () => {
  const operations = buildSeedOperations();

  assert.equal(operations.length, 15);
  assert.equal(operations[0].updateOne.filter.propertyName, dataset[0].propertyName);
  assert.equal(operations[0].updateOne.update.$setOnInsert.monthlyRent, null);
  assert.equal(operations[0].updateOne.update.$setOnInsert.latitude, null);
  assert.equal(operations[0].updateOne.update.$setOnInsert.ownerId, null);
  assert.equal(
    operations[0].updateOne.update.$setOnInsert.publicationStatus,
    "approved"
  );
  assert.equal(operations[0].updateOne.upsert, true);
});

test("MongoDB schema accepts the current listing data with unknown values", async () => {
  const stays = dataset.map(
    (listing, index) => new Stay({ ...listing, id: index + 1 })
  );

  await Promise.all(stays.map((stay) => stay.validate()));
  assert.equal(stays.length, 15);
  assert.equal(stays[0].monthlyRent, null);
  assert.deepEqual(stays[0].images, []);
  assert.equal(stays[0].latitude, null);
  assert.equal(stays[0].isVerified, false);
});
