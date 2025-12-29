/**
 * pokemon-generator.js - ACE Species and Bootstrap Pokemon Generator
 * 
 * Responsibilities:
 * - Generate 80-byte Pokemon structures for ACE species
 * - Generate Thumb->ARM bootstrap Bad Egg Pokemon
 * - Handle language-specific species IDs
 * 
 * Design Pattern: Factory Method
 * - createAceSpecies() - Factory for ACE species Pokemon
 * - createBootstrap() - Factory for bootstrap Bad Egg
 * - Internal strategies for different species types
 * 
 * Pokemon Structure (80 bytes):
 * - 0x00: Personality (4 bytes)
 * - 0x04: OT ID (4 bytes)
 * - 0x08: Nickname (10 bytes)
 * - 0x12: Language (1 byte)
 * - 0x13: Flags (1 byte) - hasSpecies at bit 1
 * - 0x14: OT Name (7 bytes)
 * - 0x1B: Markings (1 byte)
 * - 0x1C: Checksum (2 bytes)
 * - 0x1E: Padding (2 bytes)
 * - 0x20: Encrypted data (48 bytes)
 */

const {
    POKEMON_STRUCTURE,
    BOOTSTRAP_DATA,
    LANGUAGE_CODES,
    getSpeciesId
} = require('./species-data');

/**
 * Pokemon Generator - Creates ACE species and bootstrap Pokemon.
 * Uses Factory Method pattern with internal strategy selection.
 */
class PokemonGenerator {
    /**
     * Creates generator instance for specific language.
     * 
     * @param {string} language - Game language (english, german, etc.)
     */
    constructor(language) {
        this._language = language.toLowerCase();
        this._languageCode = LANGUAGE_CODES[this._language] || LANGUAGE_CODES.english;
    }

    /**
     * Factory Method: Creates ACE species Pokemon.
     * 
     * The generated Pokemon uses a minimal structure where:
     * - Species ID is stored in both checksum field (0x1C) and encrypted data
     * - hasSpecies flag (bit 1) is set at offset 0x13
     * - Personality and OT ID are equal so encryption key = 0 (no encryption)
     * 
     * @param {string} speciesType - 'arm-stable', 'arm-metastable', or 'thumb'
     * @returns {Buffer} 80-byte Pokemon data buffer
     * @throws {Error} If species type not available for language
     */
    createAceSpecies(speciesType) {
        const speciesId = getSpeciesId(this._language, speciesType);

        if (speciesId === null) {
            throw new Error(
                `Species type '${speciesType}' not available for language '${this._language}'`
            );
        }

        // Allocate 80-byte buffer initialized to zeros
        const buffer = Buffer.alloc(POKEMON_STRUCTURE.totalSize, 0);

        // Use matching PID and OTID so encryption key (PID XOR OTID) = 0
        // This means encrypted data = unencrypted data (simplifies structure)
        // Use non-zero value so game doesn't treat slot as empty
        // Value chosen so PID % 24 = 0, giving substructure order GAEM (Growth first)
        const personality = 0x00000018;  // 24 in decimal, so 24 % 24 = 0
        const otId = 0x00000018;         // Same as PID, so XOR = 0

        buffer.writeUInt32LE(personality, POKEMON_STRUCTURE.personality);
        buffer.writeUInt32LE(otId, POKEMON_STRUCTURE.otId);

        // Set nickname (10 bytes) - fill with terminator
        const nickname = Buffer.alloc(10, 0xFF);
        nickname.copy(buffer, POKEMON_STRUCTURE.nickname);

        // Set language code
        buffer.writeUInt8(this._languageCode, POKEMON_STRUCTURE.language);

        // Set flags - hasSpecies (bit 1) must be set, NOT egg, NOT bad egg
        buffer.writeUInt8(POKEMON_STRUCTURE.flagHasSpecies, POKEMON_STRUCTURE.flags);

        // Set OT name (7 bytes) - fill with terminator
        const otName = Buffer.alloc(7, 0xFF);
        otName.copy(buffer, POKEMON_STRUCTURE.otName);

        // Build encrypted data with species ID (key=0 so no actual encryption)
        const encryptedData = this._buildEncryptedData(speciesId, personality, otId);
        encryptedData.copy(buffer, POKEMON_STRUCTURE.encryptedData);

        // Calculate and set checksum from encrypted data
        const checksumValue = this._calculateDataChecksum(encryptedData);
        buffer.writeUInt16LE(checksumValue, POKEMON_STRUCTURE.checksum);

        return buffer;
    }

    /**
     * Factory Method: Creates Thumb->ARM bootstrap Pokemon.
     * 
     * The bootstrap is a "Bad Egg" containing bx r15 instruction (0x4778)
     * in its personality value. When Thumb code executes, it hits this
     * instruction and switches to ARM mode.
     * 
     * @returns {Buffer} 80-byte Pokemon data buffer
     */
    createBootstrap() {
        const buffer = Buffer.alloc(POKEMON_STRUCTURE.totalSize, 0);

        // Personality contains bx r15 instruction (0x4778) in lower half
        // The instruction switches from Thumb to ARM mode
        const personality = BOOTSTRAP_DATA.personalityWithBx;
        buffer.writeUInt32LE(personality, POKEMON_STRUCTURE.personality);

        // OT ID (using 0)
        buffer.writeUInt32LE(0x00000000, POKEMON_STRUCTURE.otId);

        // Nickname - appears as "Bad Egg" in game
        this._writeNickname(buffer, 'BOOTSTRAP');

        // Language
        buffer.writeUInt8(this._languageCode, POKEMON_STRUCTURE.language);

        // Flags - set isBadEgg (bit 0) and hasSpecies (bit 1)
        const flags = POKEMON_STRUCTURE.flagIsBadEgg | POKEMON_STRUCTURE.flagHasSpecies;
        buffer.writeUInt8(flags, POKEMON_STRUCTURE.flags);

        // OT name
        this._writeOtName(buffer, 'BOOT');

        // Encrypted data - minimal, just needs valid checksum
        // Bootstrap species ID doesn't matter; the bx instruction is in PID
        const thumbSpeciesId = getSpeciesId(this._language, 'thumb') || 0x0001;
        const encryptedData = this._buildEncryptedData(thumbSpeciesId, personality, 0);
        encryptedData.copy(buffer, POKEMON_STRUCTURE.encryptedData);

        // Checksum
        const checksumValue = this._calculateDataChecksum(encryptedData);
        buffer.writeUInt16LE(checksumValue, POKEMON_STRUCTURE.checksum);

        return buffer;
    }

    /**
     * Writes nickname to Pokemon buffer using Gen 3 character encoding.
     * 
     * @param {Buffer} buffer - Pokemon buffer
     * @param {string} name - Nickname string (max 10 chars)
     * @private
     */
    _writeNickname(buffer, name) {
        const encoded = this._encodeString(name, 10);
        encoded.copy(buffer, POKEMON_STRUCTURE.nickname);
    }

    /**
     * Writes OT name to Pokemon buffer.
     * 
     * @param {Buffer} buffer - Pokemon buffer
     * @param {string} name - OT name string (max 7 chars)
     * @private
     */
    _writeOtName(buffer, name) {
        const encoded = this._encodeString(name, 7);
        encoded.copy(buffer, POKEMON_STRUCTURE.otName);
    }

    /**
     * Encodes ASCII string to Gen 3 character format.
     * Gen 3 uses custom character encoding (not ASCII).
     * 
     * @param {string} str - ASCII string
     * @param {number} maxLen - Maximum length including terminator
     * @returns {Buffer} Encoded string buffer
     * @private
     */
    _encodeString(str, maxLen) {
        const buffer = Buffer.alloc(maxLen, 0xFF);  // 0xFF is terminator

        // Character mapping (ASCII to Gen 3)
        // A-Z: 0xBB-0xD4, a-z: 0xD5-0xEE, 0-9: 0xA1-0xAA
        const charMap = {
            ' ': 0x00,
            'A': 0xBB, 'B': 0xBC, 'C': 0xBD, 'D': 0xBE, 'E': 0xBF,
            'F': 0xC0, 'G': 0xC1, 'H': 0xC2, 'I': 0xC3, 'J': 0xC4,
            'K': 0xC5, 'L': 0xC6, 'M': 0xC7, 'N': 0xC8, 'O': 0xC9,
            'P': 0xCA, 'Q': 0xCB, 'R': 0xCC, 'S': 0xCD, 'T': 0xCE,
            'U': 0xCF, 'V': 0xD0, 'W': 0xD1, 'X': 0xD2, 'Y': 0xD3,
            'Z': 0xD4,
            'a': 0xD5, 'b': 0xD6, 'c': 0xD7, 'd': 0xD8, 'e': 0xD9,
            'f': 0xDA, 'g': 0xDB, 'h': 0xDC, 'i': 0xDD, 'j': 0xDE,
            'k': 0xDF, 'l': 0xE0, 'm': 0xE1, 'n': 0xE2, 'o': 0xE3,
            'p': 0xE4, 'q': 0xE5, 'r': 0xE6, 's': 0xE7, 't': 0xE8,
            'u': 0xE9, 'v': 0xEA, 'w': 0xEB, 'x': 0xEC, 'y': 0xED,
            'z': 0xEE,
            '0': 0xA1, '1': 0xA2, '2': 0xA3, '3': 0xA4, '4': 0xA5,
            '5': 0xA6, '6': 0xA7, '7': 0xA8, '8': 0xA9, '9': 0xAA
        };

        const len = Math.min(str.length, maxLen - 1);
        for (let i = 0; i < len; i++) {
            const char = str[i];
            buffer[i] = charMap[char] || 0x00;
        }

        // Ensure terminator at end or after string
        if (len < maxLen) {
            buffer[len] = 0xFF;
        }

        return buffer;
    }

    /**
     * Builds encrypted data section containing species ID and other data.
     * 
     * Encrypted data consists of 4 substructures (12 bytes each):
     * - Growth: Species ID (2 bytes), Item (2 bytes), Experience (4 bytes), etc.
     * - Attacks: Moves and PP
     * - EVs/Condition: EVs and contest stats
     * - Miscellaneous: Met info, IVs, etc.
     * 
     * Substructure order is determined by Personality % 24.
     * Data is XOR'd with (OT_ID XOR Personality).
     * 
     * @param {number} speciesId - Species ID to embed
     * @param {number} personality - Pokemon personality value
     * @param {number} otId - Original Trainer ID
     * @returns {Buffer} 48-byte encrypted data buffer
     * @private
     */
    _buildEncryptedData(speciesId, personality, otId) {
        // Build unencrypted substructures
        const growth = Buffer.alloc(12, 0);
        const attacks = Buffer.alloc(12, 0);
        const evs = Buffer.alloc(12, 0);
        const misc = Buffer.alloc(12, 0);

        // Growth substructure: Species at offset 0
        growth.writeUInt16LE(speciesId, 0);  // Species
        growth.writeUInt16LE(0, 2);          // Held item (none)
        growth.writeUInt32LE(0, 4);          // Experience
        growth.writeUInt8(0, 8);             // PP bonuses
        growth.writeUInt8(70, 9);            // Friendship (default 70)

        // Attacks: Set one valid move (Pound = 1) to avoid issues
        attacks.writeUInt16LE(1, 0);   // Move 1: Pound
        attacks.writeUInt16LE(0, 2);   // Move 2: None
        attacks.writeUInt16LE(0, 4);   // Move 3: None
        attacks.writeUInt16LE(0, 6);   // Move 4: None
        attacks.writeUInt8(35, 8);     // PP 1 (Pound has 35 PP)

        // EVs: All zero (newly generated)
        // misc: Minimal values
        misc.writeUInt8(0, 0);  // Pokerus status
        misc.writeUInt8(0, 1);  // Met location
        // Origins info at offset 2-3
        misc.writeUInt16LE(0x0000, 2);  // Met level 0, game of origin 0
        // IVs and ability at offset 4-7
        misc.writeUInt32LE(0x00000000, 4);  // All IVs = 0
        // Ribbons at offset 8-11
        misc.writeUInt32LE(0x00000000, 8);

        // Determine substructure order from personality
        // Order table tells us which substructure to place at each position
        const order = this._getSubstructureOrder(personality);

        // Arrange substructures according to order
        // order[i] tells us which substructure (0=G, 1=A, 2=E, 3=M) goes at position i
        const substructures = [growth, attacks, evs, misc];
        const orderedData = Buffer.alloc(48);

        for (let i = 0; i < 4; i++) {
            const subIndex = order[i];  // Which substructure goes at position i
            substructures[subIndex].copy(orderedData, i * 12);
        }

        // Encrypt with XOR key
        const key = (personality ^ otId) >>> 0;
        return this._encryptData(orderedData, key);
    }

    /**
     * Gets substructure order based on personality value.
     * There are 24 possible orders (4! permutations).
     * Table sourced from game code / pokemon.lua
     * 
     * @param {number} personality - Pokemon personality value
     * @returns {number[]} Array of 4 indices indicating substructure order
     * @private
     */
    _getSubstructureOrder(personality) {
        // Substructure order table (personality % 24)
        // Each row indicates which substructure goes in each position
        // 0 = Growth, 1 = Attacks, 2 = EVs, 3 = Misc
        // Table must match game's internal order exactly
        const orderTable = [
            [0, 1, 2, 3],  //  0: GAEM
            [0, 1, 3, 2],  //  1: GAME
            [0, 2, 1, 3],  //  2: GEAM
            [0, 3, 1, 2],  //  3: GMAE
            [0, 2, 3, 1],  //  4: GEMA
            [0, 3, 2, 1],  //  5: GMEA
            [1, 0, 2, 3],  //  6: AGEM
            [1, 0, 3, 2],  //  7: AGME
            [2, 0, 1, 3],  //  8: EGAM
            [3, 0, 1, 2],  //  9: MGAE
            [2, 0, 3, 1],  // 10: EGMA
            [3, 0, 2, 1],  // 11: MGEA
            [1, 2, 0, 3],  // 12: AEGM
            [1, 3, 0, 2],  // 13: AMGE
            [2, 1, 0, 3],  // 14: EAGM
            [3, 1, 0, 2],  // 15: MAGE
            [2, 3, 0, 1],  // 16: EMGA
            [3, 2, 0, 1],  // 17: MEGA
            [1, 2, 3, 0],  // 18: AEMG
            [1, 3, 2, 0],  // 19: AMEG
            [2, 1, 3, 0],  // 20: EAMG
            [3, 1, 2, 0],  // 21: MAEG
            [2, 3, 1, 0],  // 22: EMAG
            [3, 2, 1, 0]   // 23: MEAG
        ];

        const orderIndex = personality % 24;
        return orderTable[orderIndex];
    }

    /**
     * Encrypts/decrypts data using XOR with 32-bit key.
     * Same function works for both encryption and decryption.
     * 
     * @param {Buffer} data - Data to encrypt (48 bytes)
     * @param {number} key - 32-bit XOR key
     * @returns {Buffer} Encrypted data
     * @private
     */
    _encryptData(data, key) {
        const result = Buffer.alloc(data.length);

        // XOR each 32-bit word with key
        for (let i = 0; i < data.length; i += 4) {
            const word = data.readUInt32LE(i);
            const encrypted = (word ^ key) >>> 0;
            result.writeUInt32LE(encrypted, i);
        }

        return result;
    }

    /**
     * Calculates checksum for encrypted data section.
     * Sum of all 16-bit words, masked to 16 bits.
     * 
     * @param {Buffer} encryptedData - 48 bytes of encrypted data
     * @returns {number} 16-bit checksum
     * @private
     */
    _calculateDataChecksum(encryptedData) {
        let sum = 0;

        for (let i = 0; i < encryptedData.length; i += 2) {
            sum = (sum + encryptedData.readUInt16LE(i)) & 0xFFFF;
        }

        return sum;
    }
}

module.exports = PokemonGenerator;
