const crypto = require("crypto");
const { Readable } = require("stream");
const StorageProvider = require("./StorageProvider");
const AppError = require("../utils/AppError");

const SAFE_KEY_SEGMENT = /^[A-Za-z0-9._-]+$/;

function getBlobSdk() {
    // Lazy-require keeps local-storage deployments and unrelated tests lightweight.
    return require("@vercel/blob");
}

function getBlobAuthOptions() {
    const token = String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();
    const storeId = String(process.env.BLOB_STORE_ID || "").trim();
    const options = {};
    if (token) options.token = token;
    if (storeId) options.storeId = storeId;
    return options;
}

function isNotFoundError(err, sdk) {
    if (!err) return false;
    if (sdk && sdk.BlobNotFoundError && err instanceof sdk.BlobNotFoundError) return true;
    return err.name === "BlobNotFoundError" || err.status === 404;
}

class VercelBlobStorageProvider extends StorageProvider {
    constructor() {
        super("vercel_blob");
    }

    validateStorageKey(storageKey) {
        if (typeof storageKey !== "string" || !storageKey.trim()) {
            throw AppError.badRequest("Invalid storage key", undefined, "INVALID_STORAGE_KEY");
        }

        if (
            storageKey.includes("\0") ||
            storageKey.includes("\\") ||
            storageKey.startsWith("/")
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

        return storageKey;
    }

    generateStorageKey(extension, folder = "resumes") {
        const safeFolder = String(folder).replace(/[^a-zA-Z0-9_-]/g, "") || "resumes";
        const safeExt = String(extension).replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        return `${safeFolder}/${crypto.randomUUID()}.${safeExt}`;
    }

    mapSdkError(err, sdk, fallbackMessage) {
        if (err instanceof AppError) return err;
        if (isNotFoundError(err, sdk)) {
            return AppError.notFound("Stored file not found", "FILE_NOT_FOUND");
        }
        if (
            (sdk && sdk.BlobAccessError && err instanceof sdk.BlobAccessError) ||
            (sdk && sdk.BlobStoreNotFoundError && err instanceof sdk.BlobStoreNotFoundError) ||
            (sdk && sdk.BlobStoreSuspendedError && err instanceof sdk.BlobStoreSuspendedError)
        ) {
            return AppError.serviceUnavailable(
                "Resume storage service is not properly configured or accessible",
                "STORAGE_UNAVAILABLE"
            );
        }
        if (sdk && sdk.BlobFileTooLargeError && err instanceof sdk.BlobFileTooLargeError) {
            return AppError.badRequest("Resume file exceeds storage size limit", undefined, "FILE_TOO_LARGE");
        }
        return AppError.serviceUnavailable(fallbackMessage, "STORAGE_ERROR");
    }

    async save(buffer, { extension, folder = "resumes", contentType } = {}) {
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw AppError.badRequest("Empty file payload", undefined, "EMPTY_FILE");
        }

        const sdk = getBlobSdk();
        const storageKey = this.generateStorageKey(extension, folder);

        try {
            const result = await sdk.put(storageKey, buffer, {
                access: "private",
                addRandomSuffix: false,
                allowOverwrite: false,
                ...(contentType ? { contentType } : {}),
                ...getBlobAuthOptions()
            });

            return {
                storageProvider: this.name,
                storageKey: this.validateStorageKey(result && result.pathname ? result.pathname : storageKey)
            };
        } catch (err) {
            throw this.mapSdkError(err, sdk, "Failed to store resume file");
        }
    }

    async getStream(storageKey) {
        const key = this.validateStorageKey(storageKey);
        const sdk = getBlobSdk();

        try {
            const result = await sdk.get(key, {
                access: "private",
                useCache: false,
                ...getBlobAuthOptions()
            });

            if (!result || result.statusCode !== 200 || !result.stream) {
                throw AppError.notFound("Stored file not found", "FILE_NOT_FOUND");
            }

            // Convert Web ReadableStream to Node.js Readable so stream.on/pipe work identically to fs streams.
            return Readable.fromWeb(result.stream);
        } catch (err) {
            throw this.mapSdkError(err, sdk, "Failed to read resume file");
        }
    }

    async getBuffer(storageKey) {
        const key = this.validateStorageKey(storageKey);
        const sdk = getBlobSdk();

        try {
            const result = await sdk.get(key, {
                access: "private",
                useCache: false,
                ...getBlobAuthOptions()
            });

            if (!result || result.statusCode !== 200 || !result.stream) {
                throw AppError.notFound("Stored file not found", "FILE_NOT_FOUND");
            }

            const arrayBuffer = await new Response(result.stream).arrayBuffer();
            return Buffer.from(arrayBuffer);
        } catch (err) {
            throw this.mapSdkError(err, sdk, "Failed to read resume file");
        }
    }

    async delete(storageKey) {
        const key = this.validateStorageKey(storageKey);
        const sdk = getBlobSdk();

        try {
            await sdk.del(key, getBlobAuthOptions());
            return true;
        } catch (err) {
            if (isNotFoundError(err, sdk)) {
                return false;
            }
            throw this.mapSdkError(err, sdk, "Failed to delete resume file");
        }
    }

    async exists(storageKey) {
        const key = this.validateStorageKey(storageKey);
        const sdk = getBlobSdk();

        try {
            await sdk.head(key, getBlobAuthOptions());
            return true;
        } catch (err) {
            if (isNotFoundError(err, sdk)) {
                return false;
            }
            throw this.mapSdkError(err, sdk, "Failed to check resume file");
        }
    }
}

module.exports = VercelBlobStorageProvider;
