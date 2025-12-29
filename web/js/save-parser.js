import {
    SAVE_STRUCTURE,
    POKEMON_STRUCTURE,
    TARGET_SLOTS,
    encodeBoxName
} from './species-data.js';
import {
    calculateSectionChecksum,
    validateSectionChecksum,
    updateSectionChecksum,
    validateSignature,
    getSectionId,
    getSaveIndex
} from './checksum.js';

class SaveParser {
    constructor(inputBuffer) {
        const source = inputBuffer instanceof ArrayBuffer ? new Uint8Array(inputBuffer) : new Uint8Array(inputBuffer);
        if (source.length < SAVE_STRUCTURE.saveFileSize) {
            throw new Error(`Invalid save file size: expected at least ${SAVE_STRUCTURE.saveFileSize} bytes, got ${source.length} bytes`);
        }

        this._buffer = new Uint8Array(SAVE_STRUCTURE.saveFileSize);
        this._buffer.set(source.subarray(0, SAVE_STRUCTURE.saveFileSize));

        this._extraData = source.length > SAVE_STRUCTURE.saveFileSize
            ? source.subarray(SAVE_STRUCTURE.saveFileSize)
            : null;

        this._parseStructure();
    }

    _parseStructure() {
        this._slotA = this._parseSaveSlot(SAVE_STRUCTURE.saveSlotA);
        this._slotB = this._parseSaveSlot(SAVE_STRUCTURE.saveSlotB);

        const indexA = this._slotA.sections[0]
            ? getSaveIndex(this._getSectionBuffer(this._slotA.sections[0].offset))
            : -1;
        const indexB = this._slotB.sections[0]
            ? getSaveIndex(this._getSectionBuffer(this._slotB.sections[0].offset))
            : -1;

        if (indexA >= indexB) {
            this._activeSlot = this._slotA;
            this._activeSlotName = 'A';
        } else {
            this._activeSlot = this._slotB;
            this._activeSlotName = 'B';
        }
    }

    _parseSaveSlot(slotOffset) {
        const sections = {};
        let valid = true;

        for (let i = 0; i < SAVE_STRUCTURE.sectionsPerSlot; i++) {
            const sectionOffset = slotOffset + (i * SAVE_STRUCTURE.sectionSize);
            const sectionBuffer = this._getSectionBuffer(sectionOffset);

            if (!validateSignature(sectionBuffer)) {
                valid = false;
                continue;
            }

            const sectionId = getSectionId(sectionBuffer);
            if (sectionId >= 0 && sectionId < 14) {
                sections[sectionId] = {
                    offset: sectionOffset,
                    id: sectionId,
                    checksumValid: validateSectionChecksum(sectionBuffer).valid
                };
            }
        }

        return { sections, valid, offset: slotOffset };
    }

    _getSectionBuffer(offset) {
        return this._buffer.subarray(offset, offset + SAVE_STRUCTURE.sectionSize);
    }

    _calculateSlotLocation(box, slot) {
        const absoluteSlot = ((box - 1) * SAVE_STRUCTURE.slotsPerBox) + slot;
        const byteOffset = absoluteSlot * SAVE_STRUCTURE.boxPokemonSize;
        const pcDataOffset = 4 + byteOffset; // skip current box byte

        const sectionIndex = Math.floor(pcDataOffset / SAVE_STRUCTURE.sectionDataSize);
        const offsetInSection = pcDataOffset % SAVE_STRUCTURE.sectionDataSize;
        const sectionId = SAVE_STRUCTURE.pcBoxSectionStart + sectionIndex;

        return { sectionId, offsetInSection, absoluteSlot };
    }

    readPokemonFromSlot(box, slot) {
        const location = this._calculateSlotLocation(box, slot);
        const section = this._activeSlot.sections[location.sectionId];
        if (!section) {
            throw new Error(`Section ${location.sectionId} not found in active save slot`);
        }

        const pokemonOffset = section.offset + location.offsetInSection;
        const pokemonBuffer = this._buffer.subarray(
            pokemonOffset,
            pokemonOffset + SAVE_STRUCTURE.boxPokemonSize
        );

        const view = new DataView(pokemonBuffer.buffer, pokemonBuffer.byteOffset, pokemonBuffer.byteLength);
        const personality = view.getUint32(0, true);
        if (personality === 0) {
            return null;
        }

        return new Uint8Array(pokemonBuffer);
    }

    writePokemonToSlot(box, slot, pokemonData) {
        if (!pokemonData || pokemonData.length !== SAVE_STRUCTURE.boxPokemonSize) {
            throw new Error(`Invalid Pokemon data size: expected ${SAVE_STRUCTURE.boxPokemonSize}`);
        }

        const location = this._calculateSlotLocation(box, slot);

        [this._slotA, this._slotB].forEach(saveSlot => {
            const section = saveSlot.sections[location.sectionId];
            if (section) {
                const offset = section.offset + location.offsetInSection;
                this._buffer.set(pokemonData, offset);
            }
        });
    }

    isSlotEmpty(box, slot) {
        const mon = this.readPokemonFromSlot(box, slot);
        return mon === null;
    }

    validateTargetSlots(language, speciesType, includeBootstrap) {
        const issues = [];
        const aceSlot = TARGET_SLOTS.aceSpecies;
        if (!this.isSlotEmpty(aceSlot.box, aceSlot.slot)) {
            issues.push(`${aceSlot.description} is not empty`);
        }

        if (includeBootstrap || speciesType === 'thumb') {
            const bootSlot = TARGET_SLOTS.bootstrap;
            if (!this.isSlotEmpty(bootSlot.box, bootSlot.slot)) {
                issues.push(`${bootSlot.description} is not empty (needed for bootstrap)`);
            }
        }

        if (language.toLowerCase() === 'english' && speciesType === 'arm-stable') {
            TARGET_SLOTS.englishConflictSlots.forEach(conflict => {
                if (!this.isSlotEmpty(conflict.box, conflict.slot)) {
                    issues.push(`${conflict.description} must be empty for English ARM stable species`);
                }
            });
        }

        return { valid: issues.length === 0, message: issues.join('; ') };
    }

    recalculateChecksums() {
        [this._slotA, this._slotB].forEach(saveSlot => {
            for (let sectionId = SAVE_STRUCTURE.pcBoxSectionStart; sectionId <= SAVE_STRUCTURE.pcBoxSectionEnd; sectionId++) {
                const section = saveSlot.sections[sectionId];
                if (section) {
                    const sectionBuffer = this._getSectionBuffer(section.offset);
                    updateSectionChecksum(sectionBuffer);
                }
            }
        });
    }

    writeBoxNames(boxNames) {
        if (!boxNames || boxNames.length !== SAVE_STRUCTURE.totalBoxes) {
            throw new Error('boxNames must be array of 14 elements');
        }

        const boxNamesOffset = 0x8344;

        [this._slotA, this._slotB].forEach(saveSlot => {
            for (let boxIndex = 0; boxIndex < SAVE_STRUCTURE.totalBoxes; boxIndex++) {
                const nameBuffer = boxNames[boxIndex];
                if (!nameBuffer) continue;

                const nameOffset = boxNamesOffset + (boxIndex * 9);
                const sectionIndex = Math.floor(nameOffset / SAVE_STRUCTURE.sectionDataSize);
                const offsetInSection = nameOffset % SAVE_STRUCTURE.sectionDataSize;
                const sectionId = SAVE_STRUCTURE.pcBoxSectionStart + sectionIndex;

                const section = saveSlot.sections[sectionId];
                if (section) {
                    const absoluteOffset = section.offset + offsetInSection;
                    this._buffer.set(nameBuffer.subarray(0, 9), absoluteOffset);
                }
            }
        });
    }

    getSaveInfo() {
        return {
            activeSlot: this._activeSlotName,
            slotAValid: this._slotA.valid,
            slotBValid: this._slotB.valid,
            sectionsFound: Object.keys(this._activeSlot.sections).length,
            checksumStatus: this._getChecksumStatus()
        };
    }

    getTrainerInfo() {
        const section = this._activeSlot.sections[0];
        if (!section) return null;

        const sectionBuffer = this._getSectionBuffer(section.offset);
        const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);

        const nameBytes = sectionBuffer.subarray(0, 8);
        const name = this._decodeString(nameBytes);
        const gender = view.getUint8(8) === 0 ? 'Male' : 'Female';
        const tid = view.getUint16(0x0A, true);
        const sid = view.getUint16(0x0C, true);
        const hours = view.getUint16(0x0E, true);
        const minutes = view.getUint8(0x10);
        const seconds = view.getUint8(0x11);

        return {
            name,
            gender,
            tid,
            sid,
            playtime: {
                hours,
                minutes,
                seconds,
                formatted: `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
            }
        };
    }

    _decodeString(bytes) {
        const charMap = {
            0x00: ' ', 0x01: 'À', 0x02: 'Á', 0x03: 'Â', 0x04: 'Ç', 0x05: 'È',
            0x06: 'É', 0x07: 'Ê', 0x08: 'Ë', 0x09: 'Ì', 0x0B: 'Î', 0x0C: 'Ï',
            0x0D: 'Ò', 0x0E: 'Ó', 0x0F: 'Ô', 0x10: 'Œ', 0x11: 'Ù', 0x12: 'Ú',
            0x13: 'Û', 0x14: 'Ñ', 0x15: 'ß', 0x16: 'à', 0x17: 'á', 0x19: 'ç',
            0x1A: 'è', 0x1B: 'é', 0x1C: 'ê', 0x1D: 'ë', 0x1E: 'ì', 0x20: 'î',
            0x21: 'ï', 0x22: 'ò', 0x23: 'ó', 0x24: 'ô', 0x25: 'œ', 0x26: 'ù',
            0x27: 'ú', 0x28: 'û', 0x29: 'ñ', 0x2D: '&', 0x2E: '+', 0x35: '=', 0x36: ';',
            0x51: '¿', 0x52: '¡', 0xA1: '0', 0xA2: '1', 0xA3: '2', 0xA4: '3',
            0xA5: '4', 0xA6: '5', 0xA7: '6', 0xA8: '7', 0xA9: '8', 0xAA: '9',
            0xAB: '!', 0xAC: '?', 0xAD: '.', 0xAE: '-', 0xB0: '…', 0xB1: '"', 0xB2: '"',
            0xB3: '\'', 0xB4: '\'', 0xB5: '♂', 0xB6: '♀', 0xB8: ',', 0xB9: '×',
            0xBA: '/', 0xBB: 'A', 0xBC: 'B', 0xBD: 'C', 0xBE: 'D', 0xBF: 'E',
            0xC0: 'F', 0xC1: 'G', 0xC2: 'H', 0xC3: 'I', 0xC4: 'J', 0xC5: 'K',
            0xC6: 'L', 0xC7: 'M', 0xC8: 'N', 0xC9: 'O', 0xCA: 'P', 0xCB: 'Q',
            0xCC: 'R', 0xCD: 'S', 0xCE: 'T', 0xCF: 'U', 0xD0: 'V', 0xD1: 'W',
            0xD2: 'X', 0xD3: 'Y', 0xD4: 'Z', 0xD5: 'a', 0xD6: 'b', 0xD7: 'c',
            0xD8: 'd', 0xD9: 'e', 0xDA: 'f', 0xDB: 'g', 0xDC: 'h', 0xDD: 'i',
            0xDE: 'j', 0xDF: 'k', 0xE0: 'l', 0xE1: 'm', 0xE2: 'n', 0xE3: 'o',
            0xE4: 'p', 0xE5: 'q', 0xE6: 'r', 0xE7: 's', 0xE8: 't', 0xE9: 'u',
            0xEA: 'v', 0xEB: 'w', 0xEC: 'x', 0xED: 'y', 0xEE: 'z', 0xFF: ''
        };

        let result = '';
        for (let i = 0; i < bytes.length; i++) {
            const byte = bytes[i];
            if (byte === 0xff) break;
            result += charMap[byte] || '?';
        }
        return result;
    }

    getPartyPokemon() {
        const section = this._activeSlot.sections[1];
        if (!section) return [];

        const sectionBuffer = this._getSectionBuffer(section.offset);
        const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
        const partyCount = view.getUint32(0x0234, true);
        const partyPokemon = [];

        for (let i = 0; i < 6; i++) {
            const offset = 0x0238 + (i * 100);
            const pokemonBuffer = sectionBuffer.subarray(offset, offset + 100);
            const pView = new DataView(pokemonBuffer.buffer, pokemonBuffer.byteOffset, pokemonBuffer.byteLength);
            const personality = pView.getUint32(0, true);
            if (personality === 0 || i >= partyCount) {
                partyPokemon.push(null);
                continue;
            }
            partyPokemon.push(this._parsePokemonBasic(pokemonBuffer));
        }
        return partyPokemon;
    }

    getBoxPokemon() {
        const boxes = [];
        for (let box = 1; box <= SAVE_STRUCTURE.totalBoxes; box++) {
            const boxSlots = [];
            for (let slot = 0; slot < SAVE_STRUCTURE.slotsPerBox; slot++) {
                try {
                    const pokemonBuffer = this.readPokemonFromSlot(box, slot);
                    if (pokemonBuffer) {
                        boxSlots.push(this._parsePokemonBasic(pokemonBuffer));
                    } else {
                        boxSlots.push(null);
                    }
                } catch (e) {
                    boxSlots.push(null);
                }
            }
            boxes.push(boxSlots);
        }
        return boxes;
    }

    _parsePokemonBasic(buffer) {
        const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        const personality = view.getUint32(0, true);
        const otId = view.getUint32(4, true);
        const nickname = this._decodeString(buffer.subarray(8, 18));

        const dataBuffer = new Uint8Array(buffer.subarray(0x20, 0x50));
        const dataView = new DataView(dataBuffer.buffer, dataBuffer.byteOffset, dataBuffer.byteLength);
        const encryptionKey = personality ^ otId;
        for (let i = 0; i < 48; i += 4) {
            const encrypted = dataView.getUint32(i, true);
            dataView.setUint32(i, encrypted ^ encryptionKey, true);
        }

        const order = POKEMON_STRUCTURE.substructureOrder[personality % 24];
        const growthIndex = order.indexOf('G');
        const growthOffset = growthIndex * 12;
        const species = dataView.getUint16(growthOffset, true);
        const isBadEgg = species === 0 || species > 0x019c;

        return {
            personality,
            otId,
            nickname,
            species,
            isBadEgg,
            speciesHex: `0x${species.toString(16).toUpperCase().padStart(4, '0')}`
        };
    }

    getBoxNames() {
        const boxNames = [];
        const boxNamesOffset = 0x8344;
        for (let boxIndex = 0; boxIndex < SAVE_STRUCTURE.totalBoxes; boxIndex++) {
            const nameOffset = boxNamesOffset + (boxIndex * 9);
            const sectionIndex = Math.floor(nameOffset / SAVE_STRUCTURE.sectionDataSize);
            const offsetInSection = nameOffset % SAVE_STRUCTURE.sectionDataSize;
            const sectionId = SAVE_STRUCTURE.pcBoxSectionStart + sectionIndex;
            const section = this._activeSlot.sections[sectionId];
            if (section) {
                const absoluteOffset = section.offset + offsetInSection;
                const nameBytes = this._buffer.subarray(absoluteOffset, absoluteOffset + 9);
                boxNames.push(this._decodeString(nameBytes));
            } else {
                boxNames.push(`BOX ${boxIndex + 1}`);
            }
        }
        return boxNames;
    }

    _getChecksumStatus() {
        const status = { valid: 0, invalid: 0 };
        Object.values(this._activeSlot.sections).forEach(section => {
            if (section.checksumValid) {
                status.valid++;
            } else {
                status.invalid++;
            }
        });
        return status;
    }

    getBuffer() {
        if (!this._extraData || this._extraData.length === 0) {
            return new Uint8Array(this._buffer);
        }
        const out = new Uint8Array(this._buffer.length + this._extraData.length);
        out.set(this._buffer, 0);
        out.set(this._extraData, this._buffer.length);
        return out;
    }
}

export default SaveParser;
