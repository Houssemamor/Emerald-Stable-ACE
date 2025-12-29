/**
 * main.js - Electron Main Process
 * 
 * Responsibilities:
 * - Application lifecycle management
 * - Window creation and management
 * - IPC handlers for save file operations
 * - Native file dialog integration
 * 
 * Design Pattern: Module Pattern
 * - Encapsulates Electron main process logic
 * - Exposes IPC handlers for renderer communication
 */

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const SaveParser = require('./src/save-parser');
const PokemonGenerator = require('./src/pokemon-generator');

let mainWindow = null;

/**
 * Creates the main application window.
 * Window is configured with secure defaults and preload script.
 */
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,    // Security: isolate renderer context
            nodeIntegration: false,    // Security: disable node in renderer
            sandbox: true              // Security: enable sandbox
        },
        icon: path.join(__dirname, 'assets', 'icon.png'),
        title: 'Emerald ACE Generator',
        backgroundColor: '#1a1a2e'     // Match dark theme background
    });

    mainWindow.loadFile('index.html');

    // Remove menu bar for cleaner UI
    mainWindow.setMenuBarVisibility(false);
}

// Application ready - create window
app.whenReady().then(() => {
    createWindow();

    // macOS: recreate window when dock icon clicked and no windows exist
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

// Quit application when all windows closed (except macOS)
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// -----------------------------------------------------------------------------
// IPC Handlers - Bridge between renderer and main process
// -----------------------------------------------------------------------------

/**
 * IPC: open-save-file
 * Opens native file dialog for .sav file selection.
 * Returns file path and parsed save data, or null if cancelled.
 */
ipcMain.handle('open-save-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select Pokemon Emerald Save File',
        filters: [
            { name: 'Save Files', extensions: ['sav'] },
            { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
    });

    if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' };
    }

    const filePath = result.filePaths[0];

    try {
        const buffer = fs.readFileSync(filePath);
        const parser = new SaveParser(buffer);
        const saveInfo = parser.getSaveInfo();

        return {
            success: true,
            filePath: filePath,
            fileName: path.basename(filePath),
            saveInfo: saveInfo
        };
    } catch (error) {
        return {
            success: false,
            error: `Failed to parse save file: ${error.message}`
        };
    }
});

/**
 * IPC: generate-ace-species
 * Generates ACE species and optionally bootstrap in save file.
 * 
 * @param {Object} options - Generation options
 * @param {string} options.filePath - Path to source .sav file
 * @param {string} options.language - Game language (english, german, etc.)
 * @param {string} options.speciesType - Type: 'arm-stable', 'arm-metastable', 'thumb'
 * @param {boolean} options.includeBootstrap - Whether to generate Thumb->ARM bootstrap
 * @param {string} options.aceCodeId - ID of ACE code to write to box names (null = none)
 */
ipcMain.handle('generate-ace-species', async (event, options) => {
    const { filePath, language, speciesType, includeBootstrap, aceCodeId } = options;

    try {
        // Read original save file
        const buffer = Buffer.from(fs.readFileSync(filePath));
        const parser = new SaveParser(buffer);

        // Validate slot availability
        const slotCheck = parser.validateTargetSlots(language, speciesType, includeBootstrap);
        if (!slotCheck.valid) {
            return {
                success: false,
                error: `Slot conflict: ${slotCheck.message}`
            };
        }

        // Generate Pokemon data using Factory pattern
        const generator = new PokemonGenerator(language);

        // Get target slot locations from species-data
        const speciesData = require('./src/species-data');
        const aceSlot = speciesData.TARGET_SLOTS.aceSpecies;
        const bootSlot = speciesData.TARGET_SLOTS.bootstrap;

        // Generate primary ACE species at Box 10 Slot 19 (0-indexed: slot 18)
        const aceSpeciesData = generator.createAceSpecies(speciesType);
        parser.writePokemonToSlot(aceSlot.box, aceSlot.slot, aceSpeciesData);

        // Generate Thumb->ARM bootstrap if requested (or required for Thumb species)
        if (includeBootstrap || speciesType === 'thumb') {
            const bootstrapData = generator.createBootstrap();
            parser.writePokemonToSlot(bootSlot.box, bootSlot.slot, bootstrapData);
        }

        // Write ACE code to box names if selected
        let aceCodeWritten = null;
        if (aceCodeId) {
            const aceCode = speciesData.getAceCode(aceCodeId);
            if (aceCode) {
                const boxNameBuffers = aceCode.boxes.map(name =>
                    name ? speciesData.encodeBoxName(name) : null
                );
                parser.writeBoxNames(boxNameBuffers);
                aceCodeWritten = aceCode.name;
            }
        }

        // Recalculate checksums for modified sections
        parser.recalculateChecksums();

        // Get modified buffer
        const modifiedBuffer = parser.getBuffer();

        // Prompt for save location
        const saveResult = await dialog.showSaveDialog(mainWindow, {
            title: 'Save Modified Save File',
            defaultPath: filePath.replace('.sav', '_ace.sav'),
            filters: [
                { name: 'Save Files', extensions: ['sav'] }
            ]
        });

        if (saveResult.canceled) {
            return { success: false, error: 'Save cancelled' };
        }

        fs.writeFileSync(saveResult.filePath, modifiedBuffer);

        return {
            success: true,
            outputPath: saveResult.filePath,
            speciesGenerated: speciesType,
            bootstrapGenerated: includeBootstrap || speciesType === 'thumb',
            aceCodeWritten: aceCodeWritten
        };

    } catch (error) {
        return {
            success: false,
            error: `Generation failed: ${error.message}`
        };
    }
});

/**
 * IPC: write-box-names-only
 * Writes only box names to save file without generating ACE species.
 * Used when user already has an ACE species and just wants to change the code.
 * 
 * @param {Object} options - Options
 * @param {string} options.filePath - Path to source .sav file
 * @param {string} options.language - Game language
 * @param {string} options.aceCodeId - ID of ACE code to write to box names
 */
ipcMain.handle('write-box-names-only', async (event, options) => {
    const { filePath, language, aceCodeId } = options;

    try {
        // Read original save file
        const buffer = Buffer.from(fs.readFileSync(filePath));
        const parser = new SaveParser(buffer);

        const speciesData = require('./src/species-data');

        // Write ACE code to box names
        let aceCodeWritten = null;
        if (aceCodeId) {
            const aceCode = speciesData.getAceCode(aceCodeId);
            if (aceCode) {
                const boxNameBuffers = aceCode.boxes.map(name =>
                    name ? speciesData.encodeBoxName(name) : null
                );
                parser.writeBoxNames(boxNameBuffers);
                aceCodeWritten = aceCode.name;
            } else {
                return {
                    success: false,
                    error: `ACE code "${aceCodeId}" not found`
                };
            }
        } else {
            return {
                success: false,
                error: 'No ACE code selected'
            };
        }

        // Recalculate checksums for modified sections
        parser.recalculateChecksums();

        // Get modified buffer
        const modifiedBuffer = parser.getBuffer();

        // Prompt for save location
        const saveResult = await dialog.showSaveDialog(mainWindow, {
            title: 'Save Modified Save File',
            defaultPath: filePath.replace('.sav', '_boxnames.sav'),
            filters: [
                { name: 'Save Files', extensions: ['sav'] }
            ]
        });

        if (saveResult.canceled) {
            return { success: false, error: 'Save cancelled' };
        }

        fs.writeFileSync(saveResult.filePath, modifiedBuffer);

        return {
            success: true,
            outputPath: saveResult.filePath,
            aceCodeWritten: aceCodeWritten
        };

    } catch (error) {
        return {
            success: false,
            error: `Failed to write box names: ${error.message}`
        };
    }
});

/**
 * IPC: get-species-info
 * Returns species information for a given language.
 * Used to populate UI with available options.
 */
ipcMain.handle('get-species-info', async (event, language) => {
    const speciesData = require('./src/species-data');
    return speciesData.getLanguageInfo(language);
});
/**
 * IPC: get-ace-codes
 * Returns list of ACE codes available for a given language.
 * Used to populate the ACE code selector dropdown.
 */
ipcMain.handle('get-ace-codes', async (event, language) => {
    const speciesData = require('./src/species-data');
    return speciesData.getAceCodesForLanguage(language);
});

/**
 * IPC: get-save-details
 * Returns detailed save information for visualization.
 * Includes trainer info, party Pokemon, and box Pokemon.
 * 
 * @param {string} filePath - Path to .sav file
 * @returns {Object} Save details with trainer, party, boxes data
 */
ipcMain.handle('get-save-details', async (event, filePath) => {
    try {
        const buffer = fs.readFileSync(filePath);
        const parser = new SaveParser(buffer);

        return {
            success: true,
            trainerInfo: parser.getTrainerInfo(),
            party: parser.getPartyPokemon(),
            boxes: parser.getBoxPokemon(),
            boxNames: parser.getBoxNames()
        };
    } catch (error) {
        return {
            success: false,
            error: `Failed to read save details: ${error.message}`
        };
    }
});