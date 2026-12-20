/**
 * Base storage provider interface so local disk storage and future cloud providers
 * (e.g., AWS S3) share an identical contract without modifying controllers or services.
 */
class StorageProvider {
    constructor(name) {
        this.name = name;
    }

    async save(_buffer, _options) {
        throw new Error(`${this.constructor.name}.save() must be implemented`);
    }

    async getStream(_storageKey) {
        throw new Error(`${this.constructor.name}.getStream() must be implemented`);
    }

    async getBuffer(_storageKey) {
        throw new Error(`${this.constructor.name}.getBuffer() must be implemented`);
    }

    async delete(_storageKey) {
        throw new Error(`${this.constructor.name}.delete() must be implemented`);
    }

    async exists(_storageKey) {
        throw new Error(`${this.constructor.name}.exists() must be implemented`);
    }
}

module.exports = StorageProvider;
