import bcrypt from "bcryptjs";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { promisify } from "node:util";
import "./config.js";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "relomate_session";
const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;
const SESSION_DURATION_MS = SESSION_DURATION_SECONDS * 1000;
const JWT_ISSUER = "relomate";
const BCRYPT_ROUNDS = 12;

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function readSessionToken(request) {
  const prefix = `${SESSION_COOKIE}=`;
  const cookie = (request.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : null;
}

function hashSessionId(sessionId) {
  return createHash("sha256").update(sessionId).digest("hex");
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured.");
  }
  return secret;
}

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

async function verifyLegacyScryptPassword(password, storedHash) {
  const [algorithm, saltHex, derivedKeyHex] = storedHash.split("$");
  if (algorithm !== "scrypt" || !saltHex || !derivedKeyHex) {
    return false;
  }

  const expectedKey = Buffer.from(derivedKeyHex, "hex");
  const actualKey = await scrypt(
    password,
    Buffer.from(saltHex, "hex"),
    expectedKey.length
  );
  return (
    expectedKey.length === actualKey.length &&
    timingSafeEqual(expectedKey, actualKey)
  );
}

async function verifyPassword(password, storedHash) {
  if (storedHash.startsWith("scrypt$")) {
    return verifyLegacyScryptPassword(password, storedHash);
  }
  return bcrypt.compare(password, storedHash);
}

async function createSession(user, SessionModel, response) {
  const sessionId = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const token = jwt.sign(
    { jti: sessionId },
    getJwtSecret(),
    {
      subject: String(user._id),
      issuer: JWT_ISSUER,
      expiresIn: SESSION_DURATION_SECONDS,
    }
  );

  await SessionModel.create({
    tokenHash: hashSessionId(sessionId),
    userId: user._id,
    expiresAt,
  });
  response.cookie(SESSION_COOKIE, token, {
    ...sessionCookieOptions(),
    maxAge: SESSION_DURATION_MS,
  });
}

export function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role || "seeker",
  };
}

function unauthorized(response, detail = "Your session is no longer valid. Please sign in again.") {
  response.clearCookie(SESSION_COOKIE, sessionCookieOptions());
  return response.status(401).json({ detail });
}

export function createRequireAuth({ UserModel, SessionModel }) {
  return async (request, response, next) => {
    const token = readSessionToken(request);
    if (!token) {
      return response.status(401).json({ detail: "You are not signed in." });
    }

    let claims;
    try {
      claims = jwt.verify(token, getJwtSecret(), { issuer: JWT_ISSUER });
    } catch {
      return unauthorized(response, "Your session has expired. Please sign in again.");
    }

    if (
      typeof claims !== "object" ||
      typeof claims.sub !== "string" ||
      typeof claims.jti !== "string"
    ) {
      return unauthorized(response);
    }

    try {
      const session = await SessionModel.findOne({
        tokenHash: hashSessionId(claims.jti),
        userId: claims.sub,
        expiresAt: { $gt: new Date() },
      });
      if (!session) {
        return unauthorized(response);
      }

      const user = await UserModel.findById(claims.sub);
      if (!user || user.status === "suspended") {
        await SessionModel.deleteOne({ tokenHash: hashSessionId(claims.jti) });
        return unauthorized(response, "This account cannot sign in.");
      }

      request.authUser = publicUser(user);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.authUser) {
      return response.status(401).json({ detail: "You are not signed in." });
    }
    if (!roles.includes(request.authUser.role)) {
      return response.status(403).json({ detail: "You do not have permission to do this." });
    }
    return next();
  };
}

export function createAuthHandlers({ UserModel, SessionModel }) {
  return {
    register: async (request, response, next) => {
      const name =
        typeof request.body?.name === "string" ? request.body.name.trim() : "";
      const email =
        typeof request.body?.email === "string"
          ? request.body.email.trim().toLowerCase()
          : "";
      const password = request.body?.password;
      const role = request.body?.role || "seeker";

      if (
        name.length < 2 ||
        name.length > 80 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72 ||
        !["seeker", "owner"].includes(role)
      ) {
        return response.status(422).json({
          detail: "Enter a name, valid email, password between 8 and 72 bytes, and a valid account type.",
        });
      }

      try {
        const user = await UserModel.create({
          name,
          email,
          role,
          passwordHash: await hashPassword(password),
        });
        await createSession(user, SessionModel, response);
        return response.status(201).json({ user: publicUser(user) });
      } catch (error) {
        if (error.code === 11000) {
          return response
            .status(409)
            .json({ detail: "An account with this email already exists." });
        }
        return next(error);
      }
    },

    login: async (request, response, next) => {
      const email =
        typeof request.body?.email === "string"
          ? request.body.email.trim().toLowerCase()
          : "";
      const password = request.body?.password;

      if (
        !email ||
        typeof password !== "string" ||
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return response.status(422).json({ detail: "Enter your email and password." });
      }

      try {
        const user = await UserModel.findOne({ email }).select("+passwordHash");
        const passwordMatches = user
          ? await verifyPassword(password, user.passwordHash)
          : false;
        if (!passwordMatches) {
          return response
            .status(401)
            .json({ detail: "Email or password is incorrect." });
        }
        if (user.status === "suspended") {
          return response.status(403).json({ detail: "This account cannot sign in." });
        }

        if (user.passwordHash.startsWith("scrypt$")) {
          user.passwordHash = await hashPassword(password);
          await user.save();
        }

        await createSession(user, SessionModel, response);
        return response.json({ user: publicUser(user) });
      } catch (error) {
        return next(error);
      }
    },

    me: (request, response) => response.json({ user: request.authUser }),

    logout: async (request, response, next) => {
      const token = readSessionToken(request);
      try {
        if (token) {
          let claims;
          try {
            claims = jwt.verify(token, getJwtSecret(), {
              issuer: JWT_ISSUER,
              ignoreExpiration: true,
            });
          } catch {
            claims = null;
          }
          if (typeof claims === "object" && typeof claims.jti === "string") {
            await SessionModel.deleteOne({
              tokenHash: hashSessionId(claims.jti),
            });
          }
        }
        response.clearCookie(SESSION_COOKIE, sessionCookieOptions());
        return response.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
