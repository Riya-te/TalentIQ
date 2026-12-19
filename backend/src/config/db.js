const mongoose = require("mongoose");
const logger = require("./logger");

const READY_STATE_LABELS = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
};

let listenersRegistered = false;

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

    mongoose.set("strictQuery", true);

    await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000
    });

    return mongoose.connection;
}

async function disconnectDB() {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
        logger.info("MongoDB connection closed gracefully");
    }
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
    disconnectDB,
    getDBStatus
};
