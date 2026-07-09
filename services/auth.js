const crypto = require("crypto");
const path = require("path");
const { JsonDatabase } = require("./database");

const accounts = new JsonDatabase(path.join(__dirname, "..", "data", "accounts.json"));
const sessions = new Map();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return hash === crypto.scryptSync(password, salt, 64).toString("hex");
}

function createSession(username) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { username });
  return token;
}

function getSession(token) {
  return sessions.get(token);
}

function removeSession(token) {
  sessions.delete(token);
}

module.exports = { accounts, hashPassword, verifyPassword, createSession, getSession, removeSession };
