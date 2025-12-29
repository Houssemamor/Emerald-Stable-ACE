/**
 * preload.js - Secure Bridge (Context Bridge)
 * 
 * Responsibilities:
 * - Exposes safe IPC methods to renderer process
 * - Prevents direct Node.js access in renderer
 * - Validates and sanitizes data crossing the bridge
 * 
 * Design Pattern: Adapter Pattern
 * - Adapts IPC invoke calls to a clean API for renderer
 * - Abstracts Electron internals from frontend code
 * 
 * Security:
 * - Uses contextBridge for safe exposure
 * - Only exposes specific, validated methods
 * - No direct filesystem or process access in renderer
 */

const { contextBridge, ipcRenderer } = require('electron');

/**
 * API exposed to renderer process via window.electronAPI
 * Each method maps to an IPC handler in main.js
 */
contextBridge.exposeInMainWorld('electronAPI', {

    /**
     * Opens file dialog and parses selected .sav file.
     * @returns {Promise<Object>} Save file info or error
     */
    openSaveFile: () => {
        return ipcRenderer.invoke('open-save-file');
    },

    /**
     * Generates ACE species in save file.
     * @param {Object} options - Generation options
     * @param {string} options.filePath - Source save file path
     * @param {string} options.language - Game language
     * @param {string} options.speciesType - Species type to generate
     * @param {boolean} options.includeBootstrap - Include Thumb->ARM bootstrap
     * @returns {Promise<Object>} Generation result
     */
    generateAceSpecies: (options) => {
        // Validate options before sending to main process
        if (!options || typeof options !== 'object') {
            return Promise.resolve({ success: false, error: 'Invalid options' });
        }
        if (!options.filePath || typeof options.filePath !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid file path' });
        }
        if (!options.language || typeof options.language !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid language' });
        }
        if (!options.speciesType || typeof options.speciesType !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid species type' });
        }

        return ipcRenderer.invoke('generate-ace-species', options);
    },

    /**
     * Gets species information for a language.
     * @param {string} language - Language code
     * @returns {Promise<Object>} Available species for language
     */
    getSpeciesInfo: (language) => {
        if (!language || typeof language !== 'string') {
            return Promise.resolve(null);
        }
        return ipcRenderer.invoke('get-species-info', language);
    },

    /**
     * Gets available ACE codes for a language.
     * @param {string} language - Language code
     * @returns {Promise<Array>} List of available ACE codes
     */
    getAceCodes: (language) => {
        if (!language || typeof language !== 'string') {
            return Promise.resolve([]);
        }
        return ipcRenderer.invoke('get-ace-codes', language);
    },

    /**
     * Writes only box names to save file.
     * @param {Object} options - Options
     * @param {string} options.filePath - Source save file path
     * @param {string} options.language - Game language
     * @param {string} options.aceCodeId - ACE code ID to write
     * @returns {Promise<Object>} Result
     */
    writeBoxNamesOnly: (options) => {
        if (!options || typeof options !== 'object') {
            return Promise.resolve({ success: false, error: 'Invalid options' });
        }
        if (!options.filePath || typeof options.filePath !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid file path' });
        }
        if (!options.aceCodeId || typeof options.aceCodeId !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid ACE code' });
        }
        return ipcRenderer.invoke('write-box-names-only', options);
    },

    /**
     * Gets detailed save information for visualization.
     * Retrieves trainer info, party Pokemon, and box Pokemon.
     * @param {string} filePath - Path to .sav file
     * @returns {Promise<Object>} Save details with trainer, party, boxes
     */
    getSaveDetails: (filePath) => {
        if (!filePath || typeof filePath !== 'string') {
            return Promise.resolve({ success: false, error: 'Invalid file path' });
        }
        return ipcRenderer.invoke('get-save-details', filePath);
    }
});
