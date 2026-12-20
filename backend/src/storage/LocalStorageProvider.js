const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const StorageProvider = require("./StorageProvider");
const AppError = require("../utils/AppError");

const SAFE_KEY_SEGMENT = /^[A-Za-z0-9._-]+$/;

class LocalStorageProvider extends StorageProvider {
    constructor(baseDir) {
        super("local");
        const configuredDir = baseDir || process.env.UPLOAD_DIR || "uploads";
        this.baseDir = path.resolve(process.cwd(), configuredDir);
    }

    resolveSafePath(storageKey) {
        if (typeof storageKey !== "string" || !storageKey.trim()) {
            throw AppError.badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
        }

        if (
            storageKey.includes("\0") ||
            storageKey.includes("\\") ||
            storageKey.startsWith("/") ||
            path.isAbsolute(storageKey)
        ) {
            throw AppError.badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
        }

        const segments = storageKey.split("/");
        if (
            segments.length === 0 ||
            segments.some((seg) => !seg || seg === "." || seg === ".." || !SAFE_KEY_SEGMENT.test(seg))
        ) {
            throw AppError.badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
        }

        const resolved = path.resolve(this.baseDir, ...segments);
        const rootPrefix = this.baseDir.endsWith(path.sep) ? this.baseDir : `${this.baseDir}${path.sep}`;

        if (!resolved.startsWith(rootPrefix)) {
            throw AppError.badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
        }

        return resolved;
    }

    generateStorageKey(extension, folder = "resumes") {
        const safeFolder = String(folder).replace(/[^a-zA-Z0-9_-]/g, "") || "resumes";
        const safeExt = String(extension).replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        return `${safeFolder}/${crypto.randomUUID()}.${safeExt}`;
    }

    async save(buffer, { extension, folder = "resumes" } = {}) {
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw AppError.badRequest("Empty file payload", undefined, "EMPTY_FILE");
        }

        const storageKey = this.generateStorageKey(extension, folder);
        const targetPath = this.resolveSafePath(storageKey);

        await fsp.mkdir(path.dirname(targetPath), { recursive: true });
        await fsp.writeFile(targetPath, buffer, { flag: "wx" });

        return {
            storageProvider: this.name,
            storageKey
        };
    }

    async getStream(storageKey) {
        const targetPath = this.resolveSafePath(storageKey);
        try {
            await fsp.access(targetPath, fs.constants.R_OK);
        } catch {
            throw AppError.notFound("Stored file not found", "FILE_NOT_FOUND");
        }
        return fs.createReadStream(targetPath);
    }

    async getBuffer(storageKey) {
        const targetPath = this.resolveSafePath(storageKey);
        try {
            return await fsp.readFile(targetPath);
        } catch (err) {
            if (err && err.code === "ENOENT") {
                throw AppError.notFound("Stored file not found", "FILE_NOT_FOUND");
            }
            throw err;
        }
    }

    async delete(storageKey) {
        const targetPath = this.resolveSafePath(storageKey);
        try {
            await fsp.unlink(targetPath);
            return true;
        } catch (err) {
            if (err && err.code === "ENOENT") {
                return false;
            }
            throw err;
        }
    }

    async exists(storageKey) {
        const targetPath = this.resolveSafePath(storageKey);
        try {
            await fsp.access(targetPath, fs.constants.F_OK);
            return true;
        } catch {
            return false;
        }
    }
}

module.exports = LocalStorageProvider;
