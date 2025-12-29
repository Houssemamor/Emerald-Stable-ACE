/**
 * save-parser.js - Pokemon Emerald Save File Parser
 * 
 * Responsibilities:
 * - Parse .sav file structure (128KB, dual save slots)
 * - Locate and extract PC Box data from sections 5-13
 * - Read/write individual Pokemon slots
 * - Manage section checksums
 * 
 * Design Pattern: Facade Pattern
 * - Provides simplified interface to complex save structure
 * - Hides section ordering and offset calculations
 * 
 * Save Structure Overview:
 * - 128KB total, two 57KB save slots (A at 0x0000, B at 0xE000)
 * - Each slot has 14 sections of 4KB each
 * - Sections can be in any order; section ID stored in header
 * - PC Box data spans sections 5-13 (9 sections)
 */

const {
    SAVE_STRUCTURE,
    POKEMON_STRUCTURE,
    TARGET_SLOTS
} = require('./species-data');

const checksum = require('./checksum');

class SaveParser {
    /**
     * Creates SaveParser instance.
     * 
     * @param {Buffer} buffer - Raw save file buffer (128KB, may have RTC suffix)
     * @throws {Error} If buffer is too small
     */
    constructor(buffer) {
        if (!Buffer.isBuffer(buffer)) {
            throw new Error('Invalid input: expected Buffer');
        }

        // Accept files >= 128KB (some emulators append 16-byte RTC data)
        // Common sizes: 131072 (128KB), 131088 (128KB + 16B RTC)
        if (buffer.length < SAVE_STRUCTURE.saveFileSize) {
            throw new Error(
                `Invalid save file size: expected at least ${SAVE_STRUCTURE.saveFileSize} bytes, ` +
                `got ${buffer.length} bytes`
            );
        }

        // Create working copy, truncate to standard size if larger
        this._buffer = Buffer.from(buffer.slice(0, SAVE_STRUCTURE.saveFileSize));

        // Track if file had extra data (for preserving on save)
        this._originalSize = buffer.length;
        this._extraData = buffer.length > SAVE_STRUCTURE.saveFileSize
            ? Buffer.from(buffer.slice(SAVE_STRUCTURE.saveFileSize))
            : null;

        // Parse save structure
        this._parseStructure();
    }

    /**
     * Parses save file structure to locate sections and determine active slot.
     * @private
     */
    _parseStructure() {
        // Parse both save slots
        this._slotA = this._parseSaveSlot(SAVE_STRUCTURE.saveSlotA);
        this._slotB = this._parseSaveSlot(SAVE_STRUCTURE.saveSlotB);

        // Determine active slot by save index (higher = more recent)
        // Use section 0 from each slot to compare indices
        const indexA = this._slotA.sections[0] ?
            checksum.getSaveIndex(this._getSectionBuffer(this._slotA.sections[0].offset)) : -1;
        const indexB = this._slotB.sections[0] ?
            checksum.getSaveIndex(this._getSectionBuffer(this._slotB.sections[0].offset)) : -1;

        this._activeSlot = indexA >= indexB ? this._slotA : this._slotB;
        this._activeSlotName = indexA >= indexB ? 'A' : 'B';
    }

    /**
     * Parses a single save slot to build section map.
     * Sections can appear in any order; we map section ID to offset.
     * 
     * @param {number} slotOffset - Offset of save slot (0x0000 or 0xE000)
     * @returns {Object} Parsed slot with section map
     * @private
     */
    _parseSaveSlot(slotOffset) {
        const sections = {};
        let valid = true;

        // Scan all 14 sections in slot
        for (let i = 0; i < SAVE_STRUCTURE.sectionsPerSlot; i++) {
            const sectionOffset = slotOffset + (i * SAVE_STRUCTURE.sectionSize);
            const sectionBuffer = this._getSectionBuffer(sectionOffset);

            // Validate signature
            if (!checksum.validateSignature(sectionBuffer)) {
                valid = false;
                continue;
            }

            // Get section ID and map it
            const sectionId = checksum.getSectionId(sectionBuffer);
            if (sectionId >= 0 && sectionId < 14) {
                sections[sectionId] = {
                    offset: sectionOffset,
                    id: sectionId,
                    checksumValid: checksum.validateSectionChecksum(sectionBuffer).valid
                };
            }
        }

        return { sections, valid, offset: slotOffset };
    }

    /**
     * Gets section buffer at specified offset.
     * 
     * @param {number} offset - Absolute offset in save file
     * @returns {Buffer} 4KB section buffer
     * @private
     */
    _getSectionBuffer(offset) {
        return this._buffer.slice(offset, offset + SAVE_STRUCTURE.sectionSize);
    }

    /**
     * Calculates offset of Pokemon slot within PC Box sections.
     * PC data spans sections 5-13 continuously.
     * 
     * @param {number} box - Box number (1-14)
     * @param {number} slot - Slot within box (0-29)
     * @returns {Object} Section ID and offset within section
     * @private
     */
    _calculateSlotLocation(box, slot) {
        // Absolute slot index (0-based)
        const absoluteSlot = ((box - 1) * SAVE_STRUCTURE.slotsPerBox) + slot;

        // Byte offset from start of PC data
        const byteOffset = absoluteSlot * SAVE_STRUCTURE.boxPokemonSize;

        // PC data starts at section 5
        // Account for box names at start of PC data (8 + 14*9 = 134 bytes)
        // Actually, PC box Pokemon data starts at offset 4 in section 5
        const pcDataOffset = 4 + byteOffset;

        // Determine which section (5-13) and offset within
        const sectionDataSize = SAVE_STRUCTURE.sectionDataSize;
        const sectionIndex = Math.floor(pcDataOffset / sectionDataSize);
        const offsetInSection = pcDataOffset % sectionDataSize;

        // Section ID is 5 + index
        const sectionId = 5 + sectionIndex;

        return {
            sectionId: sectionId,
            offsetInSection: offsetInSection,
            absoluteSlot: absoluteSlot
        };
    }

    /**
     * Reads Pokemon data from specified box/slot.
     * 
     * @param {number} box - Box number (1-14)
     * @param {number} slot - Slot within box (0-29)
     * @returns {Buffer|null} 80-byte Pokemon buffer or null if empty
     */
    readPokemonFromSlot(box, slot) {
        const location = this._calculateSlotLocation(box, slot);
        const section = this._activeSlot.sections[location.sectionId];

        if (!section) {
            throw new Error(`Section ${location.sectionId} not found in active save slot`);
        }

        const pokemonOffset = section.offset + location.offsetInSection;
        const pokemonBuffer = this._buffer.slice(
            pokemonOffset,
            pokemonOffset + SAVE_STRUCTURE.boxPokemonSize
        );

        // Check if slot is empty (all zeros in personality)
        const personality = pokemonBuffer.readUInt32LE(0);
        if (personality === 0) {
            return null;
        }

        return pokemonBuffer;
    }

    /**
     * Writes Pokemon data to specified box/slot.
     * Modifies buffer in place.
     * 
     * @param {number} box - Box number (1-14)
     * @param {number} slot - Slot within box (0-29)
     * @param {Buffer} pokemonData - 80-byte Pokemon data buffer
     */
    writePokemonToSlot(box, slot, pokemonData) {
        if (pokemonData.length !== SAVE_STRUCTURE.boxPokemonSize) {
            throw new Error(
                `Invalid Pokemon data size: expected ${SAVE_STRUCTURE.boxPokemonSize}, ` +
                `got ${pokemonData.length}`
            );
        }

        const location = this._calculateSlotLocation(box, slot);

        // Write to BOTH save slots for safety
        [this._slotA, this._slotB].forEach(saveSlot => {
            const section = saveSlot.sections[location.sectionId];
            if (section) {
                const pokemonOffset = section.offset + location.offsetInSection;
                pokemonData.copy(this._buffer, pokemonOffset);
            }
        });
    }

    /**
     * Checks if a slot is empty (no Pokemon).
     * 
     * @param {number} box - Box number (1-14)
     * @param {number} slot - Slot within box (0-29)
     * @returns {boolean} True if slot is empty
     */
    isSlotEmpty(box, slot) {
        const pokemon = this.readPokemonFromSlot(box, slot);
        return pokemon === null;
    }

    /**
     * Validates target slots for ACE generation.
     * Checks that required slots are empty and conflict slots are clear.
     * 
     * @param {string} language - Game language
     * @param {string} speciesType - Species type being generated
     * @param {boolean} includeBootstrap - Whether bootstrap will be generated
     * @returns {Object} Validation result with valid flag and message
     */
    validateTargetSlots(language, speciesType, includeBootstrap) {
        const issues = [];

        // Check ACE species slot (Box 10 Slot 19)
        const aceSlot = TARGET_SLOTS.aceSpecies;
        if (!this.isSlotEmpty(aceSlot.box, aceSlot.slot)) {
            issues.push(`${aceSlot.description} is not empty`);
        }

        // Check bootstrap slot if needed
        if (includeBootstrap || speciesType === 'thumb') {
            const bootSlot = TARGET_SLOTS.bootstrap;
            if (!this.isSlotEmpty(bootSlot.box, bootSlot.slot)) {
                issues.push(`${bootSlot.description} is not empty (needed for bootstrap)`);
            }
        }

        // Check English-specific conflict slots
        if (language.toLowerCase() === 'english' && speciesType === 'arm-stable') {
            TARGET_SLOTS.englishConflictSlots.forEach(conflict => {
                if (!this.isSlotEmpty(conflict.box, conflict.slot)) {
                    issues.push(`${conflict.description} must be empty for English ARM stable species`);
                }
            });
        }

        return {
            valid: issues.length === 0,
            message: issues.join('; ')
        };
    }

    /**
     * Recalculates checksums for all modified sections.
     * Should be called after all Pokemon writes are complete.
     */
    recalculateChecksums() {
        // Update checksums in both save slots
        [this._slotA, this._slotB].forEach(saveSlot => {
            // Update PC box sections (5-13)
            for (let sectionId = 5; sectionId <= 13; sectionId++) {
                const section = saveSlot.sections[sectionId];
                if (section) {
                    const sectionBuffer = this._buffer.slice(
                        section.offset,
                        section.offset + SAVE_STRUCTURE.sectionSize
                    );
                    checksum.updateSectionChecksum(sectionBuffer);
                }
            }
        });
    }

    /**
     * Writes box names to the save file.
     * Box names are stored after Pokemon data in PC storage.
     * 
     * PC Storage Layout (in sections 5-13):
     * - Offset 0x0000: Current box (4 bytes)
     * - Offset 0x0004: Pokemon data (14 boxes × 30 slots × 80 bytes = 33600 bytes)
     * - Offset 0x8344: Box names (14 boxes × 9 bytes = 126 bytes)
     * - Offset 0x83C2: Box wallpapers (14 bytes)
     * 
     * @param {Array<Buffer|null>} boxNames - Array of 14 box name buffers (9 bytes each)
     */
    writeBoxNames(boxNames) {
        if (!boxNames || boxNames.length !== 14) {
            throw new Error('boxNames must be array of 14 elements');
        }

        // Box names start at offset 0x8344 from PC storage start
        // PC storage spans sections 5-13 (9 sections × 3968 bytes = 35712 bytes)
        const boxNamesOffset = 0x8344;  // 4 + (14 * 30 * 80) = 33604 ≈ 0x8344

        // Write to both save slots
        [this._slotA, this._slotB].forEach(saveSlot => {
            for (let boxIndex = 0; boxIndex < 14; boxIndex++) {
                const nameBuffer = boxNames[boxIndex];
                if (!nameBuffer) continue;  // Skip null entries

                // Calculate absolute offset within PC data
                const nameOffset = boxNamesOffset + (boxIndex * 9);

                // Find which section this falls into
                const sectionIndex = Math.floor(nameOffset / SAVE_STRUCTURE.sectionDataSize);
                const offsetInSection = nameOffset % SAVE_STRUCTURE.sectionDataSize;
                const sectionId = 5 + sectionIndex;

                const section = saveSlot.sections[sectionId];
                if (section) {
                    const absoluteOffset = section.offset + offsetInSection;
                    nameBuffer.copy(this._buffer, absoluteOffset, 0, 9);
                }
            }
        });
    }

    /**
     * Gets save file information for display.
     * 
     * @returns {Object} Save file metadata
     */
    getSaveInfo() {
        return {
            activeSlot: this._activeSlotName,
            slotAValid: this._slotA.valid,
            slotBValid: this._slotB.valid,
            sectionsFound: Object.keys(this._activeSlot.sections).length,
            checksumStatus: this._getChecksumStatus()
        };
    }

    /**
     * Gets trainer information from Section 0.
     * 
     * Section 0 Trainer Info layout (Emerald):
     * - 0x0000: Player name (8 bytes, 7 chars + 0xFF terminator)
     * - 0x0008: Gender (1 byte, 0=Male, 1=Female)
     * - 0x000A: Trainer ID (2 bytes LE, visible TID)
     * - 0x000C: Secret ID (2 bytes LE)
     * - 0x000E: Play time hours (2 bytes LE)
     * - 0x0010: Play time minutes (1 byte)
     * - 0x0011: Play time seconds (1 byte)
     * 
     * @returns {Object} Trainer info object
     */
    getTrainerInfo() {
        const section = this._activeSlot.sections[0];
        if (!section) {
            return null;
        }

        const sectionBuffer = this._getSectionBuffer(section.offset);

        // Read trainer name (bytes 0-7, 0xFF terminated)
        const nameBytes = sectionBuffer.slice(0, 8);
        const name = this._decodeString(nameBytes);

        // Read gender (byte 8)
        const gender = sectionBuffer.readUInt8(8) === 0 ? 'Male' : 'Female';

        // Read TID (bytes 10-11)
        const tid = sectionBuffer.readUInt16LE(0x0A);

        // Read SID (bytes 12-13)
        const sid = sectionBuffer.readUInt16LE(0x0C);

        // Read playtime (bytes 14-17)
        const hours = sectionBuffer.readUInt16LE(0x0E);
        const minutes = sectionBuffer.readUInt8(0x10);
        const seconds = sectionBuffer.readUInt8(0x11);

        return {
            name: name,
            gender: gender,
            tid: tid,
            sid: sid,
            playtime: {
                hours: hours,
                minutes: minutes,
                seconds: seconds,
                formatted: `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
            }
        };
    }

    /**
     * Decodes GBA string bytes to JavaScript string.
     * GBA uses custom character encoding, 0xFF = terminator.
     * 
     * @param {Buffer} bytes - Raw GBA string bytes
     * @returns {string} Decoded string
     * @private
     */
    _decodeString(bytes) {
        // GBA character map (partial, common Latin characters)
        const charMap = {
            0x00: ' ', 0x01: 'À', 0x02: 'Á', 0x03: 'Â', 0x04: 'Ç', 0x05: 'È',
            0x06: 'É', 0x07: 'Ê', 0x08: 'Ë', 0x09: 'Ì', 0x0B: 'Î', 0x0C: 'Ï',
            0x0D: 'Ò', 0x0E: 'Ó', 0x0F: 'Ô', 0x10: 'Œ', 0x11: 'Ù', 0x12: 'Ú',
            0x13: 'Û', 0x14: 'Ñ', 0x15: 'ß', 0x16: 'à', 0x17: 'á', 0x19: 'ç',
            0x1A: 'è', 0x1B: 'é', 0x1C: 'ê', 0x1D: 'ë', 0x1E: 'ì', 0x20: 'î',
            0x21: 'ï', 0x22: 'ò', 0x23: 'ó', 0x24: 'ô', 0x25: 'œ', 0x26: 'ù',
            0x27: 'ú', 0x28: 'û', 0x29: 'ñ', 0x2D: '&', 0x2E: '+',
            0x35: '=', 0x36: ';',
            0x51: '¿', 0x52: '¡',
            0xA1: '0', 0xA2: '1', 0xA3: '2', 0xA4: '3', 0xA5: '4',
            0xA6: '5', 0xA7: '6', 0xA8: '7', 0xA9: '8', 0xAA: '9',
            0xAB: '!', 0xAC: '?', 0xAD: '.', 0xAE: '-',
            0xB0: '…', 0xB1: '"', 0xB2: '"', 0xB3: '\'', 0xB4: '\'',
            0xB5: '♂', 0xB6: '♀', 0xB8: ',', 0xB9: '×', 0xBA: '/',
            0xBB: 'A', 0xBC: 'B', 0xBD: 'C', 0xBE: 'D', 0xBF: 'E',
            0xC0: 'F', 0xC1: 'G', 0xC2: 'H', 0xC3: 'I', 0xC4: 'J',
            0xC5: 'K', 0xC6: 'L', 0xC7: 'M', 0xC8: 'N', 0xC9: 'O',
            0xCA: 'P', 0xCB: 'Q', 0xCC: 'R', 0xCD: 'S', 0xCE: 'T',
            0xCF: 'U', 0xD0: 'V', 0xD1: 'W', 0xD2: 'X', 0xD3: 'Y',
            0xD4: 'Z', 0xD5: 'a', 0xD6: 'b', 0xD7: 'c', 0xD8: 'd',
            0xD9: 'e', 0xDA: 'f', 0xDB: 'g', 0xDC: 'h', 0xDD: 'i',
            0xDE: 'j', 0xDF: 'k', 0xE0: 'l', 0xE1: 'm', 0xE2: 'n',
            0xE3: 'o', 0xE4: 'p', 0xE5: 'q', 0xE6: 'r', 0xE7: 's',
            0xE8: 't', 0xE9: 'u', 0xEA: 'v', 0xEB: 'w', 0xEC: 'x',
            0xED: 'y', 0xEE: 'z',
            0xFF: ''  // Terminator
        };

        let result = '';
        for (let i = 0; i < bytes.length; i++) {
            const byte = bytes[i];
            if (byte === 0xFF) break;  // String terminator
            result += charMap[byte] || '?';
        }
        return result;
    }

    /**
     * Gets party Pokemon data from Section 1.
     * 
     * Section 1 Team/Party layout:
     * - 0x0234: Party count (4 bytes)
     * - 0x0238: Party Pokemon (6 × 100 bytes)
     * 
     * Party Pokemon structure (100 bytes):
     * - Same as box Pokemon (80 bytes) + battle stats (20 bytes)
     * 
     * @returns {Array} Array of 6 party Pokemon (null for empty slots)
     */
    getPartyPokemon() {
        const section = this._activeSlot.sections[1];
        if (!section) {
            return [];
        }

        const sectionBuffer = this._getSectionBuffer(section.offset);

        // Read party count at offset 0x0234
        const partyCount = sectionBuffer.readUInt32LE(0x0234);
        const partyPokemon = [];

        // Read each party slot (6 × 100 bytes starting at 0x0238)
        for (let i = 0; i < 6; i++) {
            const offset = 0x0238 + (i * 100);
            const pokemonBuffer = sectionBuffer.slice(offset, offset + 100);

            // Check if slot is occupied
            const personality = pokemonBuffer.readUInt32LE(0);
            if (personality === 0 || i >= partyCount) {
                partyPokemon.push(null);
                continue;
            }

            // Decrypt and parse basic Pokemon info
            partyPokemon.push(this._parsePokemonBasic(pokemonBuffer));
        }

        return partyPokemon;
    }

    /**
     * Gets all box Pokemon for visualization.
     * Returns array of 14 boxes, each containing 30 slot entries.
     * 
     * @returns {Array} 2D array [14 boxes][30 slots] with Pokemon info or null
     */
    getBoxPokemon() {
        const boxes = [];

        for (let box = 1; box <= 14; box++) {
            const boxSlots = [];
            for (let slot = 0; slot < 30; slot++) {
                try {
                    const pokemonBuffer = this.readPokemonFromSlot(box, slot);
                    if (pokemonBuffer) {
                        boxSlots.push(this._parsePokemonBasic(pokemonBuffer));
                    } else {
                        boxSlots.push(null);
                    }
                } catch (error) {
                    boxSlots.push(null);
                }
            }
            boxes.push(boxSlots);
        }

        return boxes;
    }

    /**
     * Parses basic Pokemon information from raw buffer.
     * Decrypts data substructure to read species and other info.
     * 
     * Pokemon structure (80 bytes box format):
     * - 0x00: Personality Value (4 bytes)
     * - 0x04: OT ID (4 bytes)
     * - 0x08: Nickname (10 bytes)
     * - 0x12: Language (1 byte)
     * - 0x14: OT Name (7 bytes)
     * - 0x20: Data (48 bytes, encrypted)
     * 
     * @param {Buffer} buffer - Raw Pokemon data buffer (80 or 100 bytes)
     * @returns {Object} Parsed Pokemon info
     * @private
     */
    _parsePokemonBasic(buffer) {
        const personality = buffer.readUInt32LE(0);
        const otId = buffer.readUInt32LE(4);
        const nickname = this._decodeString(buffer.slice(8, 18));

        // Decrypt data substructure to get species
        const encryptionKey = personality ^ otId;
        const dataBuffer = Buffer.from(buffer.slice(0x20, 0x50));

        // Decrypt 48 bytes of data (12 dwords)
        for (let i = 0; i < 48; i += 4) {
            const encrypted = dataBuffer.readUInt32LE(i);
            dataBuffer.writeUInt32LE(encrypted ^ encryptionKey, i);
        }

        // Determine substructure order from personality
        // Order string like 'GAEM' means: Growth at index 0, Attacks at 1, EVs at 2, Misc at 3
        const order = POKEMON_STRUCTURE.substructureOrder[personality % 24];
        // Find position of 'G' (Growth) in the order string - this tells us which 12-byte block
        const growthBlockIndex = order.indexOf('G');
        const growthOffset = growthBlockIndex * 12;

        // Read species from Growth substructure (first 2 bytes)
        const species = dataBuffer.readUInt16LE(growthOffset);

        // Detect if this is likely a Bad Egg or glitch Pokemon
        const isBadEgg = species === 0 || species > 0x019C;

        return {
            personality: personality,
            otId: otId,
            nickname: nickname,
            species: species,
            isBadEgg: isBadEgg,
            // Format species ID for display
            speciesHex: `0x${species.toString(16).toUpperCase().padStart(4, '0')}`
        };
    }

    /**
     * Gets current box names from save file.
     * 
     * @returns {Array<string>} Array of 14 box names
     */
    getBoxNames() {
        const boxNames = [];
        const boxNamesOffset = 0x8344;

        const section5 = this._activeSlot.sections[5];
        if (!section5) {
            return Array(14).fill('BOX');
        }

        // Box names are 9 bytes each, 14 boxes total
        // They span across sections starting from section 5
        for (let boxIndex = 0; boxIndex < 14; boxIndex++) {
            const nameOffset = boxNamesOffset + (boxIndex * 9);
            const sectionIndex = Math.floor(nameOffset / SAVE_STRUCTURE.sectionDataSize);
            const offsetInSection = nameOffset % SAVE_STRUCTURE.sectionDataSize;
            const sectionId = 5 + sectionIndex;

            const section = this._activeSlot.sections[sectionId];
            if (section) {
                const absoluteOffset = section.offset + offsetInSection;
                const nameBytes = this._buffer.slice(absoluteOffset, absoluteOffset + 9);
                boxNames.push(this._decodeString(nameBytes));
            } else {
                boxNames.push(`BOX ${boxIndex + 1}`);
            }
        }

        return boxNames;
    }

    /**
     * Gets checksum validation status for all sections.
     * @private
     */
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

    /**
     * Returns modified buffer for saving.
     * Preserves any extra data (RTC bytes) from original file.
     * 
     * @returns {Buffer} Complete save file buffer
     */
    getBuffer() {
        // If original file had extra data (e.g., RTC), append it
        if (this._extraData) {
            return Buffer.concat([this._buffer, this._extraData]);
        }
        return this._buffer;
    }
}

module.exports = SaveParser;
