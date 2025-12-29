import {
    POKEMON_STRUCTURE,
    BOOTSTRAP_DATA,
    LANGUAGE_CODES,
    getSpeciesId
} from './species-data.js';

class PokemonGenerator {
    constructor(language) {
        this._language = (language || 'english').toLowerCase();
        this._languageCode = LANGUAGE_CODES[this._language] || LANGUAGE_CODES.english;
    }

    createAceSpecies(speciesType) {
        const speciesId = getSpeciesId(this._language, speciesType);
        if (speciesId === null || speciesId === undefined) {
            throw new Error(`Species type '${speciesType}' not available for language '${this._language}'`);
        }

        const buffer = new Uint8Array(POKEMON_STRUCTURE.totalSize);
        const view = new DataView(buffer.buffer);

        const personality = 0x00000018; // ensures pid % 24 = 0 (GAEM order)
        const otId = 0x00000018;       // same as PID so XOR key = 0

        view.setUint32(POKEMON_STRUCTURE.personality, personality, true);
        view.setUint32(POKEMON_STRUCTURE.otId, otId, true);

        const nickname = new Uint8Array(10);
        nickname.fill(0xff);
        buffer.set(nickname, POKEMON_STRUCTURE.nickname);

        view.setUint8(POKEMON_STRUCTURE.language, this._languageCode);
        view.setUint8(POKEMON_STRUCTURE.flags, POKEMON_STRUCTURE.flagHasSpecies);

        const otName = new Uint8Array(7);
        otName.fill(0xff);
        buffer.set(otName, POKEMON_STRUCTURE.otName);

        const encryptedData = this._buildEncryptedData(speciesId, personality, otId);
        buffer.set(encryptedData, POKEMON_STRUCTURE.encryptedData);

        const checksumValue = this._calculateDataChecksum(encryptedData);
        view.setUint16(POKEMON_STRUCTURE.checksum, checksumValue, true);

        return buffer;
    }

    createBootstrap() {
        const buffer = new Uint8Array(POKEMON_STRUCTURE.totalSize);
        const view = new DataView(buffer.buffer);

        const personality = BOOTSTRAP_DATA.personalityWithBx;
        const otId = 0;

        view.setUint32(POKEMON_STRUCTURE.personality, personality, true);
        view.setUint32(POKEMON_STRUCTURE.otId, otId, true);

        const nickname = this._encodeString('BOOTSTRAP', 10);
        buffer.set(nickname, POKEMON_STRUCTURE.nickname);

        view.setUint8(POKEMON_STRUCTURE.language, this._languageCode);
        const flags = POKEMON_STRUCTURE.flagIsBadEgg | POKEMON_STRUCTURE.flagHasSpecies;
        view.setUint8(POKEMON_STRUCTURE.flags, flags);

        const otName = this._encodeString('BOOT', 7);
        buffer.set(otName, POKEMON_STRUCTURE.otName);

        const thumbSpeciesId = getSpeciesId(this._language, 'thumb') || 0x0001;
        const encryptedData = this._buildEncryptedData(thumbSpeciesId, personality, otId);
        buffer.set(encryptedData, POKEMON_STRUCTURE.encryptedData);

        const checksumValue = this._calculateDataChecksum(encryptedData);
        view.setUint16(POKEMON_STRUCTURE.checksum, checksumValue, true);

        return buffer;
    }

    _encodeString(str, maxLen) {
        const buffer = new Uint8Array(maxLen);
        buffer.fill(0xff);

        const charMap = {
            ' ': 0x00,
            'A': 0xbb, 'B': 0xbc, 'C': 0xbd, 'D': 0xbe, 'E': 0xbf,
            'F': 0xc0, 'G': 0xc1, 'H': 0xc2, 'I': 0xc3, 'J': 0xc4,
            'K': 0xc5, 'L': 0xc6, 'M': 0xc7, 'N': 0xc8, 'O': 0xc9,
            'P': 0xca, 'Q': 0xcb, 'R': 0xcc, 'S': 0xcd, 'T': 0xce,
            'U': 0xcf, 'V': 0xd0, 'W': 0xd1, 'X': 0xd2, 'Y': 0xd3,
            'Z': 0xd4,
            'a': 0xd5, 'b': 0xd6, 'c': 0xd7, 'd': 0xd8, 'e': 0xd9,
            'f': 0xda, 'g': 0xdb, 'h': 0xdc, 'i': 0xdd, 'j': 0xde,
            'k': 0xdf, 'l': 0xe0, 'm': 0xe1, 'n': 0xe2, 'o': 0xe3,
            'p': 0xe4, 'q': 0xe5, 'r': 0xe6, 's': 0xe7, 't': 0xe8,
            'u': 0xe9, 'v': 0xea, 'w': 0xeb, 'x': 0xec, 'y': 0xed,
            'z': 0xee,
            '0': 0xa1, '1': 0xa2, '2': 0xa3, '3': 0xa4, '4': 0xa5,
            '5': 0xa6, '6': 0xa7, '7': 0xa8, '8': 0xa9, '9': 0xaa
        };

        const len = Math.min(str.length, maxLen - 1);
        for (let i = 0; i < len; i++) {
            const code = charMap[str[i]] ?? 0x00;
            buffer[i] = code;
        }
        if (len < maxLen) {
            buffer[len] = 0xff;
        }
        return buffer;
    }

    _buildEncryptedData(speciesId, personality, otId) {
        const subG = new Uint8Array(12);
        const subA = new Uint8Array(12);
        const subE = new Uint8Array(12);
        const subM = new Uint8Array(12);

        const viewG = new DataView(subG.buffer);
        const viewA = new DataView(subA.buffer);
        const viewE = new DataView(subE.buffer);
        const viewM = new DataView(subM.buffer);

        viewG.setUint16(0, speciesId, true);
        viewG.setUint16(2, 0, true); // held item
        viewG.setUint32(4, 0, true); // exp
        viewG.setUint8(8, 0);        // pp bonuses
        viewG.setUint8(9, 70);       // friendship

        viewA.setUint16(0, 1, true); // Pound
        viewA.setUint16(2, 0, true);
        viewA.setUint16(4, 0, true);
        viewA.setUint16(6, 0, true);
        viewA.setUint8(8, 35);       // PP for Pound

        viewM.setUint8(0, 0); // pokerus
        viewM.setUint8(1, 0); // met location
        viewM.setUint16(2, 0, true); // origins
        viewM.setUint32(4, 0, true); // IVs/ability
        viewM.setUint32(8, 0, true); // ribbons

        const order = this._getSubstructureOrder(personality);
        const substructures = [subG, subA, subE, subM];
        const orderedData = new Uint8Array(48);
        for (let i = 0; i < 4; i++) {
            const srcIndex = order[i];
            orderedData.set(substructures[srcIndex], i * 12);
        }

        const key = (personality ^ otId) >>> 0;
        return this._encryptData(orderedData, key);
    }

    _getSubstructureOrder(personality) {
        const orderTable = [
            [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 3, 1, 2], [0, 2, 3, 1], [0, 3, 2, 1],
            [1, 0, 2, 3], [1, 0, 3, 2], [2, 0, 1, 3], [3, 0, 1, 2], [2, 0, 3, 1], [3, 0, 2, 1],
            [1, 2, 0, 3], [1, 3, 0, 2], [2, 1, 0, 3], [3, 1, 0, 2], [2, 3, 0, 1], [3, 2, 0, 1],
            [1, 2, 3, 0], [1, 3, 2, 0], [2, 1, 3, 0], [3, 1, 2, 0], [2, 3, 1, 0], [3, 2, 1, 0]
        ];
        return orderTable[personality % 24];
    }

    _encryptData(data, key) {
        const result = new Uint8Array(data.length);
        const inView = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const outView = new DataView(result.buffer, result.byteOffset, result.byteLength);
        for (let i = 0; i < data.length; i += 4) {
            const word = inView.getUint32(i, true);
            outView.setUint32(i, (word ^ key) >>> 0, true);
        }
        return result;
    }

    _calculateDataChecksum(encryptedData) {
        let sum = 0;
        const view = new DataView(encryptedData.buffer, encryptedData.byteOffset, encryptedData.byteLength);
        for (let i = 0; i < encryptedData.length; i += 2) {
            sum = (sum + view.getUint16(i, true)) & 0xffff;
        }
        return sum;
    }
}

export default PokemonGenerator;
