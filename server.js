require("dotenv").config();

const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const compression = require("compression");
const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const mysql = require("mysql2/promise");

const app = express();
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET;
const adminSignupCode = process.env.ADMIN_SIGNUP_CODE || "";
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const uploadDir = path.join(__dirname, "uploads");

if (!jwtSecret && isProduction) {
  console.error("JWT_SECRET is required when NODE_ENV=production.");
  process.exit(1);
}

fs.mkdirSync(uploadDir, { recursive: true });

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "spotify_clone",
  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: 10
};

let pool;

app.set("trust proxy", 1);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedExtensions = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac"]);
    const extension = path.extname(file.originalname).toLowerCase();

    if (!file.mimetype.startsWith("audio/") || !allowedExtensions.has(extension)) {
      cb(new Error("Only audio files are allowed."));
      return;
    }
    cb(null, true);
  }
});

const authLimiter = require("express-rate-limit")({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(compression());
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      cb(null, true);
      return;
    }
    cb(new Error("Not allowed by CORS."));
  }
}));
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(uploadDir, {
  dotfiles: "ignore",
  immutable: isProduction,
  maxAge: isProduction ? "7d" : 0
}));

async function ensureDatabase() {
  const bootstrap = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password
  });

  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.query(`ALTER DATABASE \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.end();

  pool = mysql.createPool(dbConfig);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS songs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      artist VARCHAR(180) NOT NULL,
      genre VARCHAR(80) NOT NULL DEFAULT 'music',
      description TEXT,
      symbol VARCHAR(8) NOT NULL DEFAULT 'Music',
      colors JSON NULL,
      file_path VARCHAR(255) NOT NULL,
      uploaded_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `);

  await pool.query("ALTER TABLE users CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
  await pool.query("ALTER TABLE songs CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function signToken(user) {
  return jwt.sign(publicUser(user), jwtSecret || "dev-only-secret-change-me", { expiresIn: "7d" });
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  if (!token) {
    res.status(401).json({ message: "Login required." });
    return;
  }

  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token." });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ message: "Admin access required." });
    return;
  }
  next();
}

function songRowToClient(song) {
  let colors = ["#1ed760", "#14833b"];

  if (song.colors) {
    try {
      colors = typeof song.colors === "string" ? JSON.parse(song.colors) : song.colors;
    } catch {
      colors = ["#1ed760", "#14833b"];
    }
  }

  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    genre: song.genre,
    description: song.description || "Uploaded by an admin.",
    symbol: song.symbol || "♪",
    colors,
    url: `/${song.file_path.replace(/\\/g, "/")}`
  };
}

app.post("/api/auth/register", authLimiter, async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const role = req.body.role === "admin" ? "admin" : "user";
  const submittedAdminCode = String(req.body.adminCode || "");

  if (!name || !email || password.length < 6) {
    res.status(400).json({ message: "Name, email, and a 6+ character password are required." });
    return;
  }

  if (role === "admin" && adminSignupCode && submittedAdminCode !== adminSignupCode) {
    res.status(403).json({ message: "Valid admin signup code is required." });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
      [name, email, passwordHash, role]
    );
    const user = { id: result.insertId, name, email, role };
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      res.status(409).json({ message: "That email is already registered." });
      return;
    }
    throw error;
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const [rows] = await pool.execute("SELECT * FROM users WHERE email = ?", [email]);
  const user = rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }

  res.json({ token: signToken(user), user: publicUser(user) });
});

app.get("/api/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/songs", authenticate, async (_req, res) => {
  const [songs] = await pool.execute("SELECT * FROM songs ORDER BY created_at DESC");
  res.json({ songs: songs.map(songRowToClient) });
});

app.post("/api/songs", authenticate, requireAdmin, upload.single("audio"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ message: "Audio file is required." });
    return;
  }

  const title = String(req.body.title || "").trim();
  const artist = String(req.body.artist || "").trim();
  const genre = String(req.body.category || req.body.genre || "music").trim() || "music";
  const description = String(req.body.description || "").trim();
  const symbol = String(req.body.symbol || "♪").trim().slice(0, 2) || "♪";

  if (!title || !artist) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ message: "Song title and artist are required." });
    return;
  }

  const filePath = path.join("uploads", req.file.filename);
  const colors = JSON.stringify(["#1ed760", "#14833b"]);

  const [result] = await pool.execute(
    "INSERT INTO songs (title, artist, genre, description, symbol, colors, file_path, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [title, artist, genre, description, symbol, colors, filePath, req.user.id]
  );

  const [rows] = await pool.execute("SELECT * FROM songs WHERE id = ?", [result.insertId]);
  res.status(201).json({ song: songRowToClient(rows[0]) });
});

app.delete("/api/songs/:id", authenticate, requireAdmin, async (req, res) => {
  const [rows] = await pool.execute("SELECT * FROM songs WHERE id = ?", [req.params.id]);
  const song = rows[0];

  if (!song) {
    res.status(404).json({ message: "Song not found." });
    return;
  }

  await pool.execute("DELETE FROM songs WHERE id = ?", [req.params.id]);
  fs.unlink(path.join(__dirname, song.file_path), () => {});
  res.json({ message: "Song deleted." });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use(express.static(__dirname, {
  dotfiles: "ignore",
  etag: true,
  extensions: ["html"],
  immutable: isProduction,
  maxAge: isProduction ? "1h" : 0
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: isProduction ? "Server error." : error.message || "Server error." });
});

ensureDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Spotify clone running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Could not start server.");
    if (error.code === "ECONNREFUSED") {
      console.error(`MySQL is not accepting connections at ${dbConfig.host}:${dbConfig.port}. Start MySQL, then check DB_HOST, DB_PORT, DB_USER, and DB_PASSWORD in .env.`);
    }
    console.error({
      message: error.message,
      code: error.code,
      errno: error.errno,
      sqlState: error.sqlState
    });
    process.exit(1);
  });

process.on("SIGINT", async () => {
  if (pool) await pool.end();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  if (pool) await pool.end();
  process.exit(0);
});
