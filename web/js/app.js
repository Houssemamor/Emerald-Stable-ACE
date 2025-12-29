import SaveParser from './save-parser.js';
import PokemonGenerator from './pokemon-generator.js';
import {
    getLanguageInfo,
    getSupportedLanguages,
    getAceCodesForLanguage,
    getAceCode,
    encodeBoxName
} from './species-data.js';

const state = {
    fileName: null,
    originalBuffer: null,
    parser: null,
    saveInfo: null,
    trainerInfo: null,
    party: [],
    boxes: [],
    boxNames: [],
    language: null,
    languageInfo: null,
    speciesType: null,
    includeBootstrap: false,
    aceCodeId: null,
    availableAceCodes: [],
    boxNamesOnly: false,
    currentBox: 0,
    lastOutput: null
};

const elements = {
    filePath: document.getElementById('filePath'),
    btnSelectFile: document.getElementById('btnSelectFile'),
    fileInput: document.getElementById('fileInput'),
    saveInfo: document.getElementById('saveInfo'),
    activeSlot: document.getElementById('activeSlot'),
    sectionsFound: document.getElementById('sectionsFound'),
    languageSelect: document.getElementById('languageSelect'),
    boxNamesOnly: document.getElementById('boxNamesOnly'),
    speciesSection: document.getElementById('speciesSection'),
    speciesOptions: document.getElementById('speciesOptions'),
    constraints: document.getElementById('constraints'),
    constraintsList: document.getElementById('constraintsList'),
    bootstrapSection: document.getElementById('bootstrapSection'),
    includeBootstrap: document.getElementById('includeBootstrap'),
    aceCodeSelect: document.getElementById('aceCodeSelect'),
    aceCodeDescription: document.getElementById('aceCodeDescription'),
    messageBox: document.getElementById('messageBox'),
    btnGenerate: document.getElementById('btnGenerate'),
    btnDownload: document.getElementById('btnDownload'),
    btnGenerateBoxNamesRow: document.getElementById('btnGenerateBoxNamesRow'),
    btnGenerateBoxNames: document.getElementById('btnGenerateBoxNames'),
    emptyState: document.getElementById('emptyState'),
    trainerCardSection: document.getElementById('trainerCardSection'),
    partySection: document.getElementById('partySection'),
    boxSection: document.getElementById('boxSection'),
    trainerName: document.getElementById('trainerName'),
    trainerTid: document.getElementById('trainerTid'),
    trainerSid: document.getElementById('trainerSid'),
    trainerGender: document.getElementById('trainerGender'),
    trainerPlaytime: document.getElementById('trainerPlaytime'),
    partyGrid: document.getElementById('partyGrid'),
    boxTabs: document.getElementById('boxTabs'),
    boxNameDisplay: document.getElementById('boxNameDisplay'),
    boxGrid: document.getElementById('boxGrid')
};

function init() {
    populateLanguageOptions();
    bindEvents();
    updateGenerateButton();
}

function populateLanguageOptions() {
    const langs = getSupportedLanguages();
    langs.forEach(lang => {
        const opt = document.createElement('option');
        opt.value = lang.key;
        opt.textContent = lang.name;
        elements.languageSelect.appendChild(opt);
    });
}

function bindEvents() {
    elements.btnSelectFile.addEventListener('click', () => elements.fileInput.click());
    elements.fileInput.addEventListener('change', handleFileLoad);
    elements.languageSelect.addEventListener('change', handleLanguageChange);
    elements.boxNamesOnly.addEventListener('change', handleBoxNamesOnlyChange);
    elements.speciesOptions.addEventListener('click', (e) => {
        const option = e.target.closest('.radio-option');
        if (option && !option.classList.contains('disabled')) {
            handleSpeciesTypeChange(option.dataset.type);
        }
    });
    elements.includeBootstrap.addEventListener('change', () => {
        state.includeBootstrap = elements.includeBootstrap.checked;
    });
    elements.aceCodeSelect.addEventListener('change', handleAceCodeChange);
    elements.btnGenerate.addEventListener('click', handleGenerate);
    elements.btnDownload.addEventListener('click', downloadLastOutput);
    elements.btnGenerateBoxNames.addEventListener('click', handleGenerateBoxNamesOnly);
}

function handleFileLoad(evt) {
    const file = evt.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        try {
            const buffer = new Uint8Array(reader.result);
            const parser = new SaveParser(buffer);
            state.originalBuffer = buffer;
            state.parser = parser;
            state.fileName = file.name;
            state.saveInfo = parser.getSaveInfo();
            loadSaveDetails(parser);
            elements.filePath.textContent = file.name;
            elements.filePath.classList.add('has-file');
            elements.saveInfo.classList.remove('hidden');
            elements.activeSlot.textContent = state.saveInfo.activeSlot;
            elements.sectionsFound.textContent = `${state.saveInfo.sectionsFound}/14`;
            elements.languageSelect.disabled = false;
            hideMessage();
            resetLanguageSelection();
            state.lastOutput = null;
            elements.btnDownload.classList.add('hidden');
        } catch (error) {
            showMessage(`Failed to parse save: ${error.message}`, 'error');
        }
    };
    reader.onerror = () => showMessage('Failed to read file', 'error');
    reader.readAsArrayBuffer(file);
}

function loadSaveDetails(parser) {
    const details = {
        trainerInfo: parser.getTrainerInfo(),
        party: parser.getPartyPokemon(),
        boxes: parser.getBoxPokemon(),
        boxNames: parser.getBoxNames()
    };

    state.trainerInfo = details.trainerInfo;
    state.party = details.party;
    state.boxes = details.boxes;
    state.boxNames = details.boxNames;

    renderTrainerCard();
    renderPartyDisplay();
    renderBoxVisualizer();

    elements.emptyState.classList.add('hidden');
    elements.trainerCardSection.classList.remove('hidden');
    elements.partySection.classList.remove('hidden');
    elements.boxSection.classList.remove('hidden');
}

function handleLanguageChange() {
    const language = elements.languageSelect.value;
    if (!language) {
        resetLanguageSelection();
        return;
    }
    const info = getLanguageInfo(language);
    if (!info) {
        showMessage(`Failed to get species info for ${language}`, 'error');
        return;
    }
    state.language = language;
    state.languageInfo = info;

    updateSpeciesOptions(info.availableTypes);

    const aceCodes = getAceCodesForLanguage(language);
    state.availableAceCodes = aceCodes;
    updateAceCodeOptions(aceCodes);
    hideMessage();
}

function handleSpeciesTypeChange(speciesType) {
    state.speciesType = speciesType;
    document.querySelectorAll('.radio-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.dataset.type === speciesType) {
            opt.classList.add('selected');
            opt.querySelector('input').checked = true;
        }
    });

    const typeInfo = state.languageInfo?.availableTypes.find(t => t.type === speciesType);
    if (typeInfo && typeInfo.constraints.length > 0) {
        elements.constraintsList.innerHTML = typeInfo.constraints.map(c => `<li>${c}</li>`).join('');
        elements.constraints.classList.remove('hidden');
    } else {
        elements.constraints.classList.add('hidden');
    }

    if (speciesType === 'thumb') {
        elements.bootstrapSection.classList.add('hidden');
        state.includeBootstrap = true;
        elements.includeBootstrap.checked = true;
    } else {
        elements.bootstrapSection.classList.remove('hidden');
    }
    updateGenerateButton();
}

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

function handleAceCodeChange() {
    state.aceCodeId = elements.aceCodeSelect.value || null;
    const selectedCode = state.availableAceCodes.find(c => c.id === state.aceCodeId);
    if (selectedCode) {
        elements.aceCodeDescription.textContent = selectedCode.description;
        elements.aceCodeDescription.classList.remove('hidden');
    } else {
        elements.aceCodeDescription.classList.add('hidden');
    }
    updateGenerateButton();
}

function canGenerate() {
    return state.originalBuffer && state.language && state.speciesType;
}

function canGenerateBoxNamesOnly() {
    return state.originalBuffer && state.language && state.aceCodeId;
}

function updateGenerateButton() {
    if (state.boxNamesOnly) {
        elements.btnGenerateBoxNames.disabled = !canGenerateBoxNamesOnly();
    } else {
        elements.btnGenerate.disabled = !canGenerate();
    }
}

function handleGenerate() {
    if (!canGenerate()) return;
    elements.btnGenerate.disabled = true;
    elements.btnGenerate.textContent = 'Generating...';
    try {
        const parser = new SaveParser(new Uint8Array(state.originalBuffer));
        const validation = parser.validateTargetSlots(state.language, state.speciesType, state.includeBootstrap);
        if (!validation.valid) {
            throw new Error(`Slot conflict: ${validation.message}`);
        }

        const generator = new PokemonGenerator(state.language);
        const aceSpecies = generator.createAceSpecies(state.speciesType);
        parser.writePokemonToSlot(10, 18, aceSpecies);

        if (state.includeBootstrap || state.speciesType === 'thumb') {
            const bootstrap = generator.createBootstrap();
            parser.writePokemonToSlot(12, 3, bootstrap);
        }

        let aceCodeWritten = null;
        if (state.aceCodeId) {
            const aceCode = getAceCode(state.aceCodeId);
            if (aceCode) {
                const boxNameBuffers = aceCode.boxes.map(name => name ? encodeBoxName(name) : null);
                parser.writeBoxNames(boxNameBuffers);
                aceCodeWritten = aceCode.name;
            }
        }

        parser.recalculateChecksums();
        const output = parser.getBuffer();
        state.lastOutput = output;
        state.parser = parser;
        state.saveInfo = parser.getSaveInfo();
        loadSaveDetails(parser);

        const filename = (state.fileName || 'save').replace(/\.sav$/i, '') + '_ace.sav';
        triggerDownload(filename, output);
        elements.btnDownload.classList.remove('hidden');
        showMessage(`Generated ${state.speciesType}${aceCodeWritten ? ` with "${aceCodeWritten}"` : ''}. Downloaded ${filename}.`, 'success');
    } catch (error) {
        showMessage(`Generation failed: ${error.message}`, 'error');
    } finally {
        elements.btnGenerate.disabled = false;
        elements.btnGenerate.textContent = 'Generate ACE Species';
        updateGenerateButton();
    }
}

function handleGenerateBoxNamesOnly() {
    if (!canGenerateBoxNamesOnly()) return;
    elements.btnGenerateBoxNames.disabled = true;
    elements.btnGenerateBoxNames.textContent = 'Writing...';
    try {
        const parser = new SaveParser(new Uint8Array(state.originalBuffer));
        const aceCode = getAceCode(state.aceCodeId);
        if (!aceCode) throw new Error(`ACE code "${state.aceCodeId}" not found`);
        const boxNameBuffers = aceCode.boxes.map(name => name ? encodeBoxName(name) : null);
        parser.writeBoxNames(boxNameBuffers);
        parser.recalculateChecksums();
        const output = parser.getBuffer();
        state.lastOutput = output;
        state.parser = parser;
        state.saveInfo = parser.getSaveInfo();
        loadSaveDetails(parser);
        const filename = (state.fileName || 'save').replace(/\.sav$/i, '') + '_boxnames.sav';
        triggerDownload(filename, output);
        elements.btnDownload.classList.remove('hidden');
        showMessage(`Wrote "${aceCode.name}" to box names. Downloaded ${filename}.`, 'success');
    } catch (error) {
        showMessage(`Failed to write box names: ${error.message}`, 'error');
    } finally {
        elements.btnGenerateBoxNames.disabled = false;
        elements.btnGenerateBoxNames.textContent = 'Write Box Names Only';
        updateGenerateButton();
    }
}

function downloadLastOutput() {
    if (!state.lastOutput) return;
    const filename = (state.fileName || 'save').replace(/\.sav$/i, '') + '_patched.sav';
    triggerDownload(filename, state.lastOutput);
}

function triggerDownload(filename, data) {
    const blob = new Blob([data], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function resetLanguageSelection() {
    elements.languageSelect.value = '';
    state.language = null;
    state.languageInfo = null;
    resetSpeciesOptions();
    resetAceCodeOptions();
}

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

function resetAceCodeOptions() {
    state.aceCodeId = null;
    state.availableAceCodes = [];
    elements.aceCodeSelect.disabled = true;
    elements.aceCodeSelect.innerHTML = '<option value="">-- No code (freeze!) --</option>';
    elements.aceCodeDescription.classList.add('hidden');
}

function updateAceCodeOptions(aceCodes) {
    elements.aceCodeSelect.innerHTML = '<option value="">-- No code (freeze!) --</option>';
    aceCodes.forEach(code => {
        const option = document.createElement('option');
        option.value = code.id;
        option.textContent = code.name;
        elements.aceCodeSelect.appendChild(option);
    });
    elements.aceCodeSelect.disabled = false;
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

function showMessage(message, type = 'info') {
    elements.messageBox.textContent = message;
    elements.messageBox.className = 'info-box';
    if (type !== 'info') {
        elements.messageBox.classList.add(type);
    }
    elements.messageBox.classList.remove('hidden');
}

function hideMessage() {
    elements.messageBox.classList.add('hidden');
}

function renderTrainerCard() {
    if (!state.trainerInfo) return;
    const info = state.trainerInfo;
    elements.trainerName.textContent = info.name || 'Unknown';
    elements.trainerTid.textContent = info.tid.toString().padStart(5, '0');
    elements.trainerSid.textContent = info.sid.toString().padStart(5, '0');
    elements.trainerGender.textContent = info.gender || 'Unknown';
    elements.trainerPlaytime.textContent = info.playtime.formatted;
}

function renderPartyDisplay() {
    elements.partyGrid.innerHTML = '';
    for (let i = 0; i < 6; i++) {
        const pokemon = state.party[i];
        const slot = document.createElement('div');
        slot.className = 'party-slot';
        if (pokemon) {
            slot.classList.add('filled');
            if (pokemon.isBadEgg) slot.classList.add('bad-egg');
            slot.innerHTML = `<div class="party-slot-name">${pokemon.nickname || '???'}</div><div class="party-slot-species">${pokemon.speciesHex}</div>`;
        } else {
            slot.innerHTML = `<span>${i + 1}</span>`;
        }
        elements.partyGrid.appendChild(slot);
    }
}

function renderBoxVisualizer() {
    elements.boxTabs.innerHTML = '';
    for (let i = 0; i < 14; i++) {
        const tab = document.createElement('div');
        tab.className = 'box-tab';
        if (i === state.currentBox) tab.classList.add('active');
        tab.textContent = `${i + 1}`;
        tab.dataset.box = i;
        tab.addEventListener('click', () => handleBoxTabClick(i));
        elements.boxTabs.appendChild(tab);
    }
    renderBoxGrid(state.currentBox);
}

function handleBoxTabClick(boxIndex) {
    state.currentBox = boxIndex;
    document.querySelectorAll('.box-tab').forEach((tab, i) => {
        tab.classList.toggle('active', i === boxIndex);
    });
    renderBoxGrid(boxIndex);
}

function renderBoxGrid(boxIndex) {
    const boxName = state.boxNames[boxIndex] || `BOX ${boxIndex + 1}`;
    elements.boxNameDisplay.textContent = `Box ${boxIndex + 1}: ${boxName}`;
    elements.boxGrid.innerHTML = '';
    const boxData = state.boxes[boxIndex] || [];

    for (let slot = 0; slot < 30; slot++) {
        const pokemon = boxData[slot];
        const slotElement = document.createElement('div');
        slotElement.className = 'box-slot';

        const isAceSlot = (boxIndex === 9) && (slot === 18);
        const isBootstrapSlot = (boxIndex === 11) && (slot === 3);

        if (pokemon) {
            slotElement.classList.add('filled');
            if (pokemon.isBadEgg) slotElement.classList.add('bad-egg');
            const tooltip = document.createElement('div');
            tooltip.className = 'box-slot-tooltip';
            tooltip.textContent = `${pokemon.nickname || '???'} (${pokemon.speciesHex})`;
            slotElement.appendChild(tooltip);
        }
        if (isAceSlot) slotElement.classList.add('ace-slot');
        if (isBootstrapSlot) slotElement.classList.add('bootstrap-slot');
        if (!pokemon) slotElement.textContent = slot + 1;
        elements.boxGrid.appendChild(slotElement);
    }
}

document.addEventListener('DOMContentLoaded', init);
