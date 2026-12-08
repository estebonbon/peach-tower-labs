import axios from 'axios';

export const DEMO_NCR_ID = 'test-123';
export const DEMO_NCR_NUMBER = '2026-test';

export async function loadDemoDataset(collection, includeValidationErrors) {
    const response = await axios.get(
        `http://localhost:3000/${collection}/${encodeURIComponent(DEMO_NCR_ID)}`
    );
    const dataset = response.data?.[
        includeValidationErrors ? 'invalid' : 'valid'
    ];

    if (!dataset || typeof dataset !== 'object') {
        throw new Error(`The ${collection} demonstration data is incomplete.`);
    }

    return { ...dataset };
}
