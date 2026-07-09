const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

class JsonDatabase {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, "{}", "utf8");
    }
  }

  read() {
    try {
      return JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    } catch {
      return {};
    }
  }

  write(data) {
    const tmp = this.filePath + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  get(key) {
    const data = this.read();
    const keys = key.split(".");
    let result = data;
    for (const k of keys) {
      if (result === undefined || result === null) return undefined;
      result = result[k];
    }
    return result;
  }

  set(key, value) {
    const data = this.read();
    const keys = key.split(".");
    let current = data;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]] || typeof current[keys[i]] !== "object")
        current[keys[i]] = {};
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;
    this.write(data);
    return true;
  }

  delete(key) {
    const data = this.read();
    const keys = key.split(".");
    let current = data;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) return false;
      current = current[keys[i]];
    }
    delete current[keys[keys.length - 1]];
    this.write(data);
    return true;
  }

  all() {
    return this.read();
  }
}

const us = new JsonDatabase(path.join(DATA_DIR, "users.json"));
const ks = new JsonDatabase(path.join(DATA_DIR, "keys.json"));
const lg = new JsonDatabase(path.join(DATA_DIR, "logs.json"));

module.exports = { us, ks, lg, JsonDatabase };
