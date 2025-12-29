/**
 * renderer.js - Frontend Logic for Emerald ACE Generator
 * 
 * Responsibilities:
 * - Handle user interactions (file selection, form inputs)
 * - Communicate with main process via electronAPI
 * - Update UI state based on selections and results
 * - Render trainer card, party, and box visualizations
 * 
 * Design Pattern: Observer/Event-Driven with State Management
 * - Centralized state object
 * - UI updates driven by state changes
 * - Event handlers modify state and trigger re-renders
 */

// -----------------------------------------------------------------------------
// Application State
// -----------------------------------------------------------------------------

const state = {
    // File state
    filePath: null,
    saveInfo: null,

    // Save details for visualization
    trainerInfo: null,
    party: [],
    boxes: [],
    boxNames: [],

    // Generation options
    language: null,
    languageInfo: null,
    speciesType: null,
    includeBootstrap: false,
    aceCodeId: 'exitOnly',
    availableAceCodes: [],
    boxNamesOnly: false,

    // Box visualizer state
    currentBox: 0
};

// -----------------------------------------------------------------------------
// DOM Element References
// -----------------------------------------------------------------------------

const elements = {
    // File selection
    filePath: document.getElementById('filePath'),
    btnSelectFile: document.getElementById('btnSelectFile'),
    saveInfo: document.getElementById('saveInfo'),
    activeSlot: document.getElementById('activeSlot'),
    sectionsFound: document.getElementById('sectionsFound'),

    // Language
    languageSelect: document.getElementById('languageSelect'),

    // Box names only mode
    boxNamesOnly: document.getElementById('boxNamesOnly'),
    speciesSection: document.getElementById('speciesSection'),

    // Species type
    speciesOptions: document.getElementById('speciesOptions'),
    constraints: document.getElementById('constraints'),
    constraintsList: document.getElementById('constraintsList'),

    // Bootstrap
    bootstrapSection: document.getElementById('bootstrapSection'),
    includeBootstrap: document.getElementById('includeBootstrap'),

    // ACE code
    aceCodeSelect: document.getElementById('aceCodeSelect'),
    aceCodeDescription: document.getElementById('aceCodeDescription'),

    // Actions
    messageBox: document.getElementById('messageBox'),
    btnGenerate: document.getElementById('btnGenerate'),
    btnGenerateBoxNamesRow: document.getElementById('btnGenerateBoxNamesRow'),
    btnGenerateBoxNames: document.getElementById('btnGenerateBoxNames'),

    // Visualization panels
    emptyState: document.getElementById('emptyState'),
    trainerCardSection: document.getElementById('trainerCardSection'),
    partySection: document.getElementById('partySection'),
    boxSection: document.getElementById('boxSection'),

    // Trainer card
    trainerName: document.getElementById('trainerName'),
    trainerTid: document.getElementById('trainerTid'),
    trainerSid: document.getElementById('trainerSid'),
    trainerGender: document.getElementById('trainerGender'),
    trainerPlaytime: document.getElementById('trainerPlaytime'),

    // Party display
    partyGrid: document.getElementById('partyGrid'),

    // Box visualizer
    boxTabs: document.getElementById('boxTabs'),
    boxNameDisplay: document.getElementById('boxNameDisplay'),
    boxGrid: document.getElementById('boxGrid')
};

// -----------------------------------------------------------------------------
// Event Handlers
// -----------------------------------------------------------------------------

/**
 * Handles file selection button click.
 * Opens native file dialog, parses save file, and loads visualization data.
 */
async function handleFileSelect() {
    const result = await window.electronAPI.openSaveFile();

    if (!result.success) {
        if (result.error !== 'No file selected') {
            showMessage(result.error, 'error');
        }
        return;
    }

    // Update state with file info
    state.filePath = result.filePath;
    state.saveInfo = result.saveInfo;

    // Update file path display
    elements.filePath.textContent = result.fileName;
    elements.filePath.classList.add('has-file');
    elements.filePath.title = result.filePath;

    // Show save info
    elements.saveInfo.classList.remove('hidden');
    elements.activeSlot.textContent = result.saveInfo.activeSlot;
    elements.sectionsFound.textContent = `${result.saveInfo.sectionsFound}/14`;

    // Enable language selection
    elements.languageSelect.disabled = false;

    hideMessage();
    resetLanguageSelection();

    // Load and display save visualization data
    await loadSaveDetails(result.filePath);
}

/**
 * Loads detailed save information for visualization.
 * Fetches trainer info, party, and box data from main process.
 * 
 * @param {string} filePath - Path to save file
 */
async function loadSaveDetails(filePath) {
    const details = await window.electronAPI.getSaveDetails(filePath);

    if (!details.success) {
        console.error('Failed to load save details:', details.error);
        return;
    }

    // Update state
    state.trainerInfo = details.trainerInfo;
    state.party = details.party || [];
    state.boxes = details.boxes || [];
    state.boxNames = details.boxNames || [];

    // Render visualization components
    renderTrainerCard();
    renderPartyDisplay();
    renderBoxVisualizer();

    // Hide empty state, show visualization panels
    elements.emptyState.classList.add('hidden');
    elements.trainerCardSection.classList.remove('hidden');
    elements.partySection.classList.remove('hidden');
    elements.boxSection.classList.remove('hidden');
}

/**
 * Handles language selection change.
 * Fetches species info and ACE codes for selected language.
 */
async function handleLanguageChange() {
    const language = elements.languageSelect.value;

    if (!language) {
        state.language = null;
        state.languageInfo = null;
        resetSpeciesOptions();
        resetAceCodeOptions();
        return;
    }

    const info = await window.electronAPI.getSpeciesInfo(language);

    if (!info) {
        showMessage(`Failed to get species info for ${language}`, 'error');
        return;
    }

    state.language = language;
    state.languageInfo = info;

    updateSpeciesOptions(info.availableTypes);

    const aceCodes = await window.electronAPI.getAceCodes(language);
    state.availableAceCodes = aceCodes;
    updateAceCodeOptions(aceCodes);

    hideMessage();
}

/**
 * Handles species type selection.
 * Updates constraints display and bootstrap option visibility.
 * 
 * @param {string} speciesType - Selected species type
 */
function handleSpeciesTypeChange(speciesType) {
    state.speciesType = speciesType;

    // Update visual selection
    document.querySelectorAll('.radio-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.dataset.type === speciesType) {
            opt.classList.add('selected');
            opt.querySelector('input').checked = true;
        }
    });

    // Find type info and show constraints
    const typeInfo = state.languageInfo.availableTypes.find(t => t.type === speciesType);

    if (typeInfo && typeInfo.constraints.length > 0) {
        elements.constraintsList.innerHTML = typeInfo.constraints
            .map(c => `<li>${c}</li>`)
            .join('');
        elements.constraints.classList.remove('hidden');
    } else {
        elements.constraints.classList.add('hidden');
    }

    // Toggle bootstrap section visibility
    if (speciesType === 'thumb') {
        elements.bootstrapSection.classList.add('hidden');
        state.includeBootstrap = true;
    } else {
        elements.bootstrapSection.classList.remove('hidden');
    }

    updateGenerateButton();
}

/**
 * Handles bootstrap checkbox change.
 */
function handleBootstrapChange() {
    state.includeBootstrap = elements.includeBootstrap.checked;
}

/**
 * Handles box names only checkbox change.
 * Toggles species options visibility.
 */
function handleBoxNamesOnlyChange() {
    state.boxNamesOnly = elements.boxNamesOnly.checked;

    if (state.boxNamesOnly) {
        elements.speciesSection.classList.add('hidden');
        elements.bootstrapSection.classList.add('hidden');
        elements.btnGenerate.parentElement.classList.add('hidden');
        elements.btnGenerateBoxNamesRow.classList.remove('hidden');
    } else {
        elements.speciesSection.classList.remove('hidden');
        elements.btnGenerate.parentElement.classList.remove('hidden');
        elements.btnGenerateBoxNamesRow.classList.add('hidden');
        if (state.speciesType && state.speciesType !== 'thumb') {
            elements.bootstrapSection.classList.remove('hidden');
        }
    }

    updateGenerateButton();
}

/**
 * Handles ACE code selection change.
 */
function handleAceCodeChange() {
    state.aceCodeId = elements.aceCodeSelect.value || null;

    const selectedCode = state.availableAceCodes.find(c => c.id === state.aceCodeId);
    if (selectedCode) {
        elements.aceCodeDescription.textContent = selectedCode.description;
        elements.aceCodeDescription.classList.remove('hidden');
    } else {
        elements.aceCodeDescription.classList.add('hidden');
    }
}

/**
 * Handles generate button click.
 * Sends generation request to main process.
 */
async function handleGenerate() {
    if (!canGenerate()) {
        return;
    }

    elements.btnGenerate.disabled = true;
    elements.btnGenerate.textContent = 'Generating...';

    const aceCodeId = elements.aceCodeSelect.value || null;

    try {
        const result = await window.electronAPI.generateAceSpecies({
            filePath: state.filePath,
            language: state.language,
            speciesType: state.speciesType,
            includeBootstrap: state.includeBootstrap,
            aceCodeId: aceCodeId
        });

        if (result.success) {
            let message = `Generated ${result.speciesGenerated} species`;
            if (result.bootstrapGenerated) {
                message += ' with bootstrap';
            }
            if (result.aceCodeWritten) {
                message += ` and "${result.aceCodeWritten}" code`;
            }
            message += `. Saved to: ${result.outputPath}`;
            showMessage(message, 'success');
        } else {
            showMessage(result.error, 'error');
        }
    } catch (error) {
        showMessage(`Generation failed: ${error.message}`, 'error');
    } finally {
        elements.btnGenerate.disabled = false;
        elements.btnGenerate.textContent = 'Generate ACE Species';
        updateGenerateButton();
    }
}

/**
 * Handles box names only button click.
 */
async function handleGenerateBoxNamesOnly() {
    if (!canGenerateBoxNamesOnly()) {
        return;
    }

    elements.btnGenerateBoxNames.disabled = true;
    elements.btnGenerateBoxNames.textContent = 'Writing...';

    try {
        const result = await window.electronAPI.writeBoxNamesOnly({
            filePath: state.filePath,
            language: state.language,
            aceCodeId: state.aceCodeId
        });

        if (result.success) {
            showMessage(
                `Wrote "${result.aceCodeWritten}" code to box names. Saved to: ${result.outputPath}`,
                'success'
            );
        } else {
            showMessage(result.error, 'error');
        }
    } catch (error) {
        showMessage(`Failed to write box names: ${error.message}`, 'error');
    } finally {
        elements.btnGenerateBoxNames.disabled = false;
        elements.btnGenerateBoxNames.textContent = 'Write Box Names Only';
        updateGenerateButton();
    }
}

// -----------------------------------------------------------------------------
// Visualization Renderers
// -----------------------------------------------------------------------------

/**
 * Renders trainer card with info from save file.
 */
function renderTrainerCard() {
    if (!state.trainerInfo) {
        return;
    }

    const info = state.trainerInfo;
    elements.trainerName.textContent = info.name || 'Unknown';
    elements.trainerTid.textContent = info.tid.toString().padStart(5, '0');
    elements.trainerSid.textContent = info.sid.toString().padStart(5, '0');
    elements.trainerGender.textContent = info.gender || 'Unknown';
    elements.trainerPlaytime.textContent = info.playtime.formatted;
}

/**
 * Renders party Pokemon display (6 slots).
 */
function renderPartyDisplay() {
    elements.partyGrid.innerHTML = '';

    for (let i = 0; i < 6; i++) {
        const pokemon = state.party[i];
        const slot = document.createElement('div');
        slot.className = 'party-slot';

        if (pokemon) {
            slot.classList.add('filled');
            if (pokemon.isBadEgg) {
                slot.classList.add('bad-egg');
            }

            slot.innerHTML = `
                <div class="party-slot-name">${pokemon.nickname || '???'}</div>
                <div class="party-slot-species">${pokemon.speciesHex}</div>
            `;
        } else {
            slot.innerHTML = `<span>${i + 1}</span>`;
        }

        elements.partyGrid.appendChild(slot);
    }
}

/**
 * Renders box visualizer with tabs and grid.
 */
function renderBoxVisualizer() {
    // Render box tabs
    elements.boxTabs.innerHTML = '';
    for (let i = 0; i < 14; i++) {
        const tab = document.createElement('div');
        tab.className = 'box-tab';
        if (i === state.currentBox) {
            tab.classList.add('active');
        }
        tab.textContent = `${i + 1}`;
        tab.dataset.box = i;
        tab.addEventListener('click', () => handleBoxTabClick(i));
        elements.boxTabs.appendChild(tab);
    }

    // Render current box grid
    renderBoxGrid(state.currentBox);
}

/**
 * Handles box tab click - switches to selected box.
 * 
 * @param {number} boxIndex - 0-based box index
 */
function handleBoxTabClick(boxIndex) {
    state.currentBox = boxIndex;

    // Update active tab
    document.querySelectorAll('.box-tab').forEach((tab, i) => {
        tab.classList.toggle('active', i === boxIndex);
    });

    renderBoxGrid(boxIndex);
}

/**
 * Renders grid for a specific box.
 * 
 * @param {number} boxIndex - 0-based box index
 */
function renderBoxGrid(boxIndex) {
    // Update box name display
    const boxName = state.boxNames[boxIndex] || `BOX ${boxIndex + 1}`;
    elements.boxNameDisplay.textContent = `Box ${boxIndex + 1}: ${boxName}`;

    // Render grid slots (6 columns x 5 rows = 30 slots)
    elements.boxGrid.innerHTML = '';
    const boxData = state.boxes[boxIndex] || [];

    for (let slot = 0; slot < 30; slot++) {
        const pokemon = boxData[slot];
        const slotElement = document.createElement('div');
        slotElement.className = 'box-slot';

        // Determine slot type for highlighting
        const isAceSlot = (boxIndex === 9) && (slot === 18);  // Box 10, Slot 19 (0-indexed: 9, 18)
        const isBootstrapSlot = (boxIndex === 11) && (slot === 3);  // Box 12, Slot 4 (0-indexed: 11, 3)

        if (pokemon) {
            slotElement.classList.add('filled');
            if (pokemon.isBadEgg) {
                slotElement.classList.add('bad-egg');
            }

            // Create tooltip
            const tooltip = document.createElement('div');
            tooltip.className = 'box-slot-tooltip';
            tooltip.textContent = `${pokemon.nickname || '???'} (${pokemon.speciesHex})`;
            slotElement.appendChild(tooltip);
        }

        if (isAceSlot) {
            slotElement.classList.add('ace-slot');
        }
        if (isBootstrapSlot) {
            slotElement.classList.add('bootstrap-slot');
        }

        // Show slot number on empty slots
        if (!pokemon) {
            slotElement.textContent = slot + 1;
        }

        elements.boxGrid.appendChild(slotElement);
    }
}

// -----------------------------------------------------------------------------
// UI Update Functions
// -----------------------------------------------------------------------------

/**
 * Resets language selection and dependent fields.
 */
function resetLanguageSelection() {
    elements.languageSelect.value = '';
    state.language = null;
    state.languageInfo = null;
    resetSpeciesOptions();
    resetAceCodeOptions();
}

/**
 * Resets species type options to disabled state.
 */
function resetSpeciesOptions() {
    state.speciesType = null;

    document.querySelectorAll('.radio-option').forEach(opt => {
        opt.classList.add('disabled');
        opt.classList.remove('selected');
        opt.querySelector('input').disabled = true;
        opt.querySelector('input').checked = false;
    });

    elements.constraints.classList.add('hidden');
    elements.bootstrapSection.classList.add('hidden');
    elements.includeBootstrap.checked = false;
    state.includeBootstrap = false;

    updateGenerateButton();
}

/**
 * Resets ACE code options to disabled state.
 */
function resetAceCodeOptions() {
    state.aceCodeId = null;
    state.availableAceCodes = [];
    elements.aceCodeSelect.disabled = true;
    elements.aceCodeSelect.innerHTML = '<option value="">-- No code (freeze!) --</option>';
    elements.aceCodeDescription.classList.add('hidden');
}

/**
 * Updates ACE code dropdown with available codes.
 * 
 * @param {Array} aceCodes - Available ACE codes
 */
function updateAceCodeOptions(aceCodes) {
    elements.aceCodeSelect.innerHTML = '<option value="">-- No code (freeze!) --</option>';

    aceCodes.forEach(code => {
        const option = document.createElement('option');
        option.value = code.id;
        option.textContent = code.name;
        elements.aceCodeSelect.appendChild(option);
    });

    elements.aceCodeSelect.disabled = false;

    // Default to exitOnly if available
    const hasExitOnly = aceCodes.some(c => c.id === 'exitOnly');
    if (hasExitOnly) {
        elements.aceCodeSelect.value = 'exitOnly';
        state.aceCodeId = 'exitOnly';
        handleAceCodeChange();
    } else {
        state.aceCodeId = null;
        elements.aceCodeDescription.classList.add('hidden');
    }
}

/**
 * Updates species options based on available types.
 * 
 * @param {Array} availableTypes - Available species types
 */
function updateSpeciesOptions(availableTypes) {
    document.querySelectorAll('.radio-option').forEach(opt => {
        opt.classList.add('disabled');
        opt.classList.remove('selected');
        opt.querySelector('input').disabled = true;
        opt.querySelector('input').checked = false;
    });

    availableTypes.forEach(typeInfo => {
        const option = document.querySelector(`.radio-option[data-type="${typeInfo.type}"]`);
        if (option) {
            option.classList.remove('disabled');
            option.querySelector('input').disabled = false;
        }
    });

    state.speciesType = null;
    elements.constraints.classList.add('hidden');
    elements.bootstrapSection.classList.add('hidden');

    updateGenerateButton();
}

/**
 * Updates generate button enabled state.
 */
function updateGenerateButton() {
    if (state.boxNamesOnly) {
        elements.btnGenerateBoxNames.disabled = !canGenerateBoxNamesOnly();
    } else {
        elements.btnGenerate.disabled = !canGenerate();
    }
}

/**
 * Checks if normal generation can proceed.
 * 
 * @returns {boolean} True if all required fields set
 */
function canGenerate() {
    return state.filePath && state.language && state.speciesType;
}

/**
 * Checks if box-names-only generation can proceed.
 * 
 * @returns {boolean} True if file, language, and ACE code set
 */
function canGenerateBoxNamesOnly() {
    return state.filePath && state.language && state.aceCodeId;
}

/**
 * Shows message in message box.
 * 
 * @param {string} message - Message text
 * @param {string} type - Message type: 'info', 'warning', 'error', 'success'
 */
function showMessage(message, type = 'info') {
    elements.messageBox.textContent = message;
    elements.messageBox.className = 'info-box';
    if (type !== 'info') {
        elements.messageBox.classList.add(type);
    }
    elements.messageBox.classList.remove('hidden');
}

/**
 * Hides message box.
 */
function hideMessage() {
    elements.messageBox.classList.add('hidden');
}

// -----------------------------------------------------------------------------
// Event Binding
// -----------------------------------------------------------------------------

/**
 * Initializes event listeners.
 */
function initEventListeners() {
    // File selection
    elements.btnSelectFile.addEventListener('click', handleFileSelect);

    // Language selection
    elements.languageSelect.addEventListener('change', handleLanguageChange);

    // Box names only mode
    elements.boxNamesOnly.addEventListener('change', handleBoxNamesOnlyChange);

    // Species type selection (delegated)
    elements.speciesOptions.addEventListener('click', (e) => {
        const option = e.target.closest('.radio-option');
        if (option && !option.classList.contains('disabled')) {
            handleSpeciesTypeChange(option.dataset.type);
        }
    });

    // Bootstrap checkbox
    elements.includeBootstrap.addEventListener('change', handleBootstrapChange);

    // ACE code selection
    elements.aceCodeSelect.addEventListener('change', handleAceCodeChange);

    // Generate buttons
    elements.btnGenerate.addEventListener('click', handleGenerate);
    elements.btnGenerateBoxNames.addEventListener('click', handleGenerateBoxNamesOnly);
}

// -----------------------------------------------------------------------------
// Initialization
// -----------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
});
