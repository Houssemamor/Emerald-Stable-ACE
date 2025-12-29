import { SAVE_STRUCTURE, POKEMON_STRUCTURE } from './species-data.js';

function calculateSectionChecksum(sectionData) {
    let sum = 0;
    const view = new DataView(sectionData.buffer, sectionData.byteOffset, sectionData.byteLength);
    const wordCount = Math.floor(sectionData.length / 4);
    for (let i = 0; i < wordCount; i++) {
        sum = (sum + view.getUint32(i * 4, true)) >>> 0;
    }
    const lower = sum & 0xffff;
    const upper = (sum >>> 16) & 0xffff;
    return (lower + upper) & 0xffff;
}

function validateSectionChecksum(sectionBuffer) {
    const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
    const storedChecksum = view.getUint16(SAVE_STRUCTURE.checksumOffset, true);
    const sectionData = sectionBuffer.subarray(0, SAVE_STRUCTURE.sectionDataSize);
    const calculatedChecksum = calculateSectionChecksum(sectionData);
    return { valid: storedChecksum === calculatedChecksum, stored: storedChecksum, calculated: calculatedChecksum };
}

function updateSectionChecksum(sectionBuffer) {
    const sectionData = sectionBuffer.subarray(0, SAVE_STRUCTURE.sectionDataSize);
    const newChecksum = calculateSectionChecksum(sectionData);
    const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
    view.setUint16(SAVE_STRUCTURE.checksumOffset, newChecksum, true);
    return newChecksum;
}

function calculatePokemonChecksum(encryptedData) {
    let sum = 0;
    const view = new DataView(encryptedData.buffer, encryptedData.byteOffset, encryptedData.byteLength);
    for (let i = 0; i < encryptedData.length; i += 2) {
        sum = (sum + view.getUint16(i, true)) & 0xffff;
    }
    return sum;
}

function validatePokemonChecksum(pokemonBuffer) {
    const view = new DataView(pokemonBuffer.buffer, pokemonBuffer.byteOffset, pokemonBuffer.byteLength);
    const storedChecksum = view.getUint16(POKEMON_STRUCTURE.checksum, true);
    const encryptedData = pokemonBuffer.subarray(
        POKEMON_STRUCTURE.encryptedData,
        POKEMON_STRUCTURE.encryptedData + 48
    );
    const calculatedChecksum = calculatePokemonChecksum(encryptedData);
    return { valid: storedChecksum === calculatedChecksum, stored: storedChecksum, calculated: calculatedChecksum };
}

function getSectionId(sectionBuffer) {
    const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
    return view.getUint16(SAVE_STRUCTURE.sectionIdOffset, true);
}

function getSaveIndex(sectionBuffer) {
    const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
    return view.getUint32(SAVE_STRUCTURE.saveIndexOffset, true);
}

function validateSignature(sectionBuffer) {
    const view = new DataView(sectionBuffer.buffer, sectionBuffer.byteOffset, sectionBuffer.byteLength);
    return view.getUint32(SAVE_STRUCTURE.signatureOffset, true) === 0x08012025;
}

export {
    calculateSectionChecksum,
    validateSectionChecksum,
    updateSectionChecksum,
    calculatePokemonChecksum,
    validatePokemonChecksum,
    getSectionId,
    getSaveIndex,
    validateSignature
};
