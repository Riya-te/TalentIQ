const mongoose = require("mongoose");
const logger = require("./logger");

const READY_STATE_LABELS = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
};

let listenersRegistered = false;

function getCache() {
    if (!globalThis.__talentiqMongooseCache) {
        globalThis.__talentiqMongooseCache = {
            conn: null,
            promise: null
        };
    }
    return globalThis.__talentiqMongooseCache;
}

function registerConnectionListeners() {
    if (listenersRegistered) return;
    listenersRegistered = true;

    mongoose.connection.on("connected", () => {
        logger.info("MongoDB connected", {
            host: mongoose.connection.host,
            dbName: mongoose.connection.name
        });
    });

    mongoose.connection.on("disconnected", () => {
        const cache = getCache();
        cache.conn = null;
        cache.promise = null;
        logger.warn("MongoDB disconnected");
    });

    mongoose.connection.on("error", (err) => {
        logger.error("MongoDB connection error", { error: err.message });
    });
}

async function connectDB(mongoUri) {
    if (!mongoUri) {
        throw new Error("MONGODB_URI is required to connect to MongoDB");
    }

    registerConnectionListeners();

    const cache = getCache();
    if (cache.conn && mongoose.connection.readyState === 1) {
        return cache.conn;
    }

    if (mongoose.connection.readyState === 1) {
        cache.conn = mongoose.connection;
        return cache.conn;
    }

    mongoose.set("strictQuery", true);

    if (!cache.promise) {
        cache.promise = mongoose
            .connect(mongoUri, {
                maxPoolSize: 10,
                minPoolSize: 0,
                serverSelectionTimeoutMS: 10000,
                socketTimeoutMS: 45000
            })
            .then(() => {
                cache.conn = mongoose.connection;
                return cache.conn;
            })
            .catch((err) => {
                cache.promise = null;
                cache.conn = null;
                throw err;
            });
    }

    return cache.promise;
}

async function ensureDBConnected(mongoUri) {
    return connectDB(mongoUri);
}

async function disconnectDB() {
    const cache = getCache();
    if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
        logger.info("MongoDB connection closed gracefully");
    }
    cache.conn = null;
    cache.promise = null;
}

function getDBStatus() {
    const readyState = mongoose.connection.readyState;
    return {
        ready: readyState === 1,
        state: READY_STATE_LABELS[readyState] || "unknown"
    };
}

module.exports = {
    connectDB,
    ensureDBConnected,
    disconnectDB,
    getDBStatus
};
