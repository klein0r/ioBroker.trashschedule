'use strict';

const { expect } = require('chai');
const BaseSource = require('../lib/source/base');

const HOUR = 60 * 60 * 1000;

async function removeOldCacheFiles(files) {
    const deleted = [];
    const adapter = {
        namespace: 'trashschedule.0',
        log: { debug: () => {}, info: () => {}, warn: () => {} },
        readDirAsync: async () => files,
        delFileAsync: async (namespace, file) => {
            deleted.push(file);
        },
    };
    const source = new BaseSource(/** @type {any} */ (adapter), 'test');
    await source.removeOldCacheFiles();
    return deleted;
}

describe('BaseSource.removeOldCacheFiles', () => {
    it('keeps cache files younger than 24 hours', async () => {
        const deleted = await removeOldCacheFiles([
            { file: 'fresh.json', isDir: false, modifiedAt: Date.now() - HOUR },
            { file: 'almost-a-day.json', isDir: false, modifiedAt: Date.now() - 23 * HOUR },
        ]);
        expect(deleted).to.deep.equal([]);
    });

    it('deletes cache files older than 24 hours (#509)', async () => {
        const deleted = await removeOldCacheFiles([
            { file: 'one-day.json', isDir: false, modifiedAt: Date.now() - 24 * HOUR - 1000 },
            { file: 'twenty-days.json', isDir: false, modifiedAt: Date.now() - 20 * 24 * HOUR },
        ]);
        expect(deleted).to.deep.equal(['one-day.json', 'twenty-days.json']);
    });

    it('deletes cache files without a usable timestamp or with one in the future', async () => {
        const deleted = await removeOldCacheFiles([
            { file: 'no-timestamp.json', isDir: false },
            { file: 'invalid-timestamp.json', isDir: false, modifiedAt: 'not a date' },
            { file: 'future.json', isDir: false, modifiedAt: Date.now() + 2 * HOUR },
        ]);
        expect(deleted).to.deep.equal(['no-timestamp.json', 'invalid-timestamp.json', 'future.json']);
    });

    it('leaves directories alone', async () => {
        const deleted = await removeOldCacheFiles([{ file: 'dir', isDir: true, modifiedAt: 0 }]);
        expect(deleted).to.deep.equal([]);
    });
});
