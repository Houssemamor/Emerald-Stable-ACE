/**
 * checksum.js - Pokemon Emerald Save File Checksum Utilities
 * 
 * Responsibilities:
 * - Calculate section checksums for save validation
 * - Validate existing checksums
 * - Calculate Pokemon data checksums
 * 
 * Design Pattern: Utility Module
 * - Pure functions with no state
 * - All functions are deterministic
 * 
 * Checksum Algorithm:
 * - Sum all 32-bit words in section data
 * - Result is lower 16 bits of sum
 */

const { SAVE_STRUCTURE, POKEMON_STRUCTURE } = require('./species-data');

/**
 * Calculates checksum for a save section.
 * Algorithm: Sum all 32-bit little-endian words, return lower 16 bits.
 * 
 * @param {Buffer} sectionData - Section data buffer (3968 bytes)
 * @returns {number} 16-bit checksum value
 */
function calculateSectionChecksum(sectionData) {
    let sum = 0;

    // Sum all 32-bit words in section data
    // Section data is 3968 bytes = 992 words
    const wordCount = Math.floor(sectionData.length / 4);

    for (let i = 0; i < wordCount; i++) {
        const word = sectionData.readUInt32LE(i * 4);
        sum = (sum + word) >>> 0;  // Keep as unsigned 32-bit
    }

    // Return lower 16 bits XOR upper 16 bits
    const lower = sum & 0xFFFF;
    const upper = (sum >>> 16) & 0xFFFF;

    return (lower + upper) & 0xFFFF;
}

/**
 * Validates checksum for a save section.
 * 
 * @param {Buffer} sectionBuffer - Full section buffer (4096 bytes)
 * @returns {Object} Validation result with valid flag and checksums
 */
function validateSectionChecksum(sectionBuffer) {
    // Read stored checksum from section header
    const storedChecksum = sectionBuffer.readUInt16LE(SAVE_STRUCTURE.checksumOffset);

    // Calculate checksum from data
    const sectionData = sectionBuffer.slice(0, SAVE_STRUCTURE.sectionDataSize);
    const calculatedChecksum = calculateSectionChecksum(sectionData);

    return {
        valid: storedChecksum === calculatedChecksum,
        stored: storedChecksum,
        calculated: calculatedChecksum
    };
}

/**
 * Updates checksum in section buffer.
 * Modifies buffer in place.
 * 
 * @param {Buffer} sectionBuffer - Full section buffer (4096 bytes)
 * @returns {number} New checksum value
 */
function updateSectionChecksum(sectionBuffer) {
    // Calculate new checksum from data
    const sectionData = sectionBuffer.slice(0, SAVE_STRUCTURE.sectionDataSize);
    const newChecksum = calculateSectionChecksum(sectionData);

    // Write new checksum to section header
    sectionBuffer.writeUInt16LE(newChecksum, SAVE_STRUCTURE.checksumOffset);

    return newChecksum;
}

/**
 * Calculates checksum for Pokemon encrypted data.
 * Used in Pokemon data structure at offset 0x1C.
 * 
 * Algorithm: Sum all 16-bit words in encrypted data section (48 bytes).
 * 
 * @param {Buffer} encryptedData - 48 bytes of encrypted Pokemon data
 * @returns {number} 16-bit checksum
 */
function calculatePokemonChecksum(encryptedData) {
    let sum = 0;

    // Sum all 16-bit words (48 bytes = 24 words)
    const wordCount = encryptedData.length / 2;

    for (let i = 0; i < wordCount; i++) {
        const word = encryptedData.readUInt16LE(i * 2);
        sum = (sum + word) & 0xFFFF;
    }

    return sum;
}

/**
 * Validates Pokemon data checksum.
 * 
 * @param {Buffer} pokemonBuffer - 80-byte Pokemon data buffer
 * @returns {Object} Validation result
 */
function validatePokemonChecksum(pokemonBuffer) {
    // Read stored checksum
    const storedChecksum = pokemonBuffer.readUInt16LE(POKEMON_STRUCTURE.checksum);

    // Calculate from encrypted data
    const encryptedData = pokemonBuffer.slice(
        POKEMON_STRUCTURE.encryptedData,
        POKEMON_STRUCTURE.encryptedData + 48
    );
    const calculatedChecksum = calculatePokemonChecksum(encryptedData);

    return {
        valid: storedChecksum === calculatedChecksum,
        stored: storedChecksum,
        calculated: calculatedChecksum
    };
}

/**
 * Gets section ID from section buffer.
 * 
 * @param {Buffer} sectionBuffer - Full section buffer
 * @returns {number} Section ID (0-13)
 */
function getSectionId(sectionBuffer) {
    return sectionBuffer.readUInt16LE(SAVE_STRUCTURE.sectionIdOffset);
}

/**
 * Gets save index from section buffer.
 * Higher index = more recent save.
 * 
 * @param {Buffer} sectionBuffer - Full section buffer
 * @returns {number} Save index
 */
function getSaveIndex(sectionBuffer) {
    return sectionBuffer.readUInt32LE(SAVE_STRUCTURE.saveIndexOffset);
}

/**
 * Validates save signature.
 * Valid signature is 0x08012025 (reversed date: 2001/20/8).
 * 
 * @param {Buffer} sectionBuffer - Full section buffer
 * @returns {boolean} True if signature is valid
 */
function validateSignature(sectionBuffer) {
    const signature = sectionBuffer.readUInt32LE(SAVE_STRUCTURE.signatureOffset);
    return signature === 0x08012025;
}

// -----------------------------------------------------------------------------
// Module Exports
// -----------------------------------------------------------------------------

module.exports = {
    calculateSectionChecksum,
    validateSectionChecksum,
    updateSectionChecksum,
    calculatePokemonChecksum,
    validatePokemonChecksum,
    getSectionId,
    getSaveIndex,
    validateSignature
};
