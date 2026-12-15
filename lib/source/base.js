'use strict';

const axios = require('axios').default;

// Cached API responses are fetched again once a day (the adapter refreshes every full hour)
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

class BaseSource {
    /**
     * @param {import('@iobroker/adapter-core').AdapterInstance} adapter ioBroker adapter instance
     * @param type
     */
    constructor(adapter, type) {
        this.adapter = adapter;
        this.type = type;
    }

    async validate() {
        return false;
    }

    /**
     * @returns {Promise<{ date: any; name: any; description: any; }[]>}
     */
    async getPickupDates() {
        return [];
    }

    getType() {
        return this.type;
    }

    async getApi(config) {
        if (typeof config === 'string') {
            config = {
                baseURL: config,
            };
        }

        const startTime = Date.now();

        this.adapter.log.debug(`[getApi] Requesting ${JSON.stringify(config)}`);
        const apiResponse = await axios({
            method: 'get',
            responseType: 'text',
            transformResponse: res => res,
            timeout: 5000,
            ...config,
        });

        if (apiResponse.status === 200) {
            const endTime = Date.now();

            this.adapter.log.debug(`[getApi] Request ${JSON.stringify(config)} finished in ${endTime - startTime} ms`);

            return apiResponse.data;
        }
        throw new Error(`Unable to get ${config}`);
    }

    async getApiCached(config, cacheKey) {
        const fileExists = await this.adapter.fileExistsAsync(this.adapter.namespace, cacheKey);

        let values = '';
        if (!fileExists) {
            values = await this.getApi(config);

            this.adapter.writeFileAsync(this.adapter.namespace, cacheKey, values);
            this.adapter.log.debug(`[getApiCached] Cached data to ${cacheKey}`);
        } else {
            this.adapter.log.debug(`[getApiCached] Loading cached data from ${cacheKey}`);

            const cacheFile = await this.adapter.readFileAsync(this.adapter.namespace, cacheKey);
            values = cacheFile.file.toString();
        }

        return values;
    }

    async removeOldCacheFiles() {
        try {
            this.adapter.log.debug(`[removeOldCacheFiles] Removing old cache files...`);

            const files = await this.adapter.readDirAsync(this.adapter.namespace, '/');
            const now = Date.now();

            for (const file of files) {
                if (!file.isDir) {
                    const dModified = new Date(file.modifiedAt ?? NaN);
                    const age = now - dModified.getTime();

                    // Delete files older than the max age, and files without a usable (or with a future) timestamp
                    if (!(age >= 0 && age < CACHE_MAX_AGE_MS)) {
                        await this.adapter.delFileAsync(this.adapter.namespace, file.file);
                        this.adapter.log.debug(`[removeOldCacheFiles] Deleted cached file: ${file.file}`);
                    } else {
                        this.adapter.log.debug(
                            `[removeOldCacheFiles] Keeping cached file: ${file.file} from ${dModified.toISOString()}`,
                        );
                    }
                }
            }
        } catch (err) {
            this.adapter.log.warn(`[removeOldCacheFiles] ${err}`);
        }
    }
}

module.exports = BaseSource;
