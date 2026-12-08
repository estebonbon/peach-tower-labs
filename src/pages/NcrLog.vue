<script setup>
import { computed, onMounted, ref } from 'vue';
import { useToast } from 'vue-toastification';
import axios from 'axios';
import NCRProgress from '../components/NCRProgress.vue';
import { DEMO_NCR_ID, DEMO_NCR_NUMBER } from '../functions/demoData.js';

const toast = useToast();
const ncrs = ref([]);
const loading = ref(true);
const error = ref('');
const archivingIds = ref(new Set());
const resettingDemoIds = ref(new Set());
const archiveDialog = ref(null);
const pendingArchive = ref(null);
const search = ref('');
const activeOnly = ref(false);
const closedOnly = ref(false);
const engineeringOnly = ref(false);
const stage = ref('');
const statusSortDirection = ref(null);

const filteredNcrs = computed(() => ncrs.value.filter((ncr) => {
    const matchesSearch = String(ncr.ncrNumber || '')
        .toLowerCase()
        .includes(search.value.trim().toLowerCase());
    const matchesStatus = (!activeOnly.value && !closedOnly.value)
        || (activeOnly.value && ncr.status === 'Active')
        || (closedOnly.value && ncr.status === 'Closed');
    const engineeringRequired = ncr.qualityInspector?.engineeringRequired
        ?? ncr.engineeringRequired;
    const matchesEngineering = !engineeringOnly.value
        || String(engineeringRequired || '').trim().toLowerCase() === 'yes';
    const matchesStage = !stage.value || ncr.stage === stage.value;

    return matchesSearch && matchesStatus && matchesEngineering && matchesStage;
}));

const sortedNcrs = computed(() => {
    if (!statusSortDirection.value) {
        return filteredNcrs.value;
    }

    const direction = statusSortDirection.value === 'asc' ? 1 : -1;
    const stageOrder = {
        Completed: 0,
        'Final Review': 1,
        'Operations Review': 2,
        'Operations Draft': 2,
        'Operations Started': 2,
        'Start Operations': 2,
        'Engineering Review': 3,
        'Engineering Draft': 3,
        'Engineering Started': 3,
        'Start Engineering': 3,
        'QI Review': 4,
        'Quality Review': 4,
        'QI Started': 4,
        'QI Complete': 4
    };

    return [...filteredNcrs.value].sort((a, b) => {
        const aOrder = a.stage === 'Completed' || a.status === 'Closed' || a.status === 'Archived'
            ? stageOrder.Completed
            : stageOrder[a.stage] ?? Number.MAX_SAFE_INTEGER;
        const bOrder = b.stage === 'Completed' || b.status === 'Closed' || b.status === 'Archived'
            ? stageOrder.Completed
            : stageOrder[b.stage] ?? Number.MAX_SAFE_INTEGER;

        return (aOrder - bOrder) * direction;
    });
});

function toggleStatusSort() {
    statusSortDirection.value = statusSortDirection.value === 'asc'
        ? 'desc'
        : 'asc';
}

async function loadNcrs() {
    loading.value = true;
    error.value = '';

    try {
        const response = await axios.get('http://localhost:3000/ncrForms');
        ncrs.value = response.data;
    } catch (loadError) {
        console.error('Failed to load NCRs:', loadError);
        error.value = 'Unable to load NCRs. Check that the database server is running.';
    } finally {
        loading.value = false;
    }
}
function resetFilters() {
    search.value = '';
    activeOnly.value = false;
    closedOnly.value = false;
    engineeringOnly.value = false;
    stage.value = '';
}

function updateActiveFilter() {
    if (activeOnly.value) {
        closedOnly.value = false;
    }
}

function updateClosedFilter() {
    if (closedOnly.value) {
        activeOnly.value = false;
    }
}

function requestArchive(ncr) {
    pendingArchive.value = ncr;
    archiveDialog.value?.showModal();
}

function cancelArchive(event) {
    if (pendingArchive.value && archivingIds.value.has(pendingArchive.value.id)) {
        event.preventDefault();
        return;
    }

    pendingArchive.value = null;
}

async function archiveNcr(ncr) {
    if (!ncr) {
        return;
    }

    if (archivingIds.value.has(ncr.id)) {
        return;
    }

    archivingIds.value = new Set(archivingIds.value).add(ncr.id);

    try {
        const archiveRecord = {
            ...ncr,
            status: 'Archived',
            archivedDate: new Date().toLocaleDateString('en-CA'),
            archiveReason: 'Completed NCR archived.'
        };
        const response = await axios.post(
            'http://localhost:3000/archives',
            archiveRecord
        );

        try {
            await axios.delete(
                `http://localhost:3000/ncrForms/${encodeURIComponent(ncr.id)}`
            );
        } catch (deleteError) {
            try {
                await axios.delete(
                    `http://localhost:3000/archives/${encodeURIComponent(response.data.id)}`
                );
            } catch (rollbackError) {
                console.error('Failed to roll back the archived NCR:', rollbackError);
                toast.error(
                    'The archive was created, but the original NCR could not be removed. Check both lists for duplicates.'
                );
                return;
            }

            throw deleteError;
        }

        ncrs.value = ncrs.value.filter(item => item.id !== ncr.id);
        archiveDialog.value?.close();
        pendingArchive.value = null;
        toast.success(`NCR ${ncr.ncrNumber} archived.`);
    } catch (archiveError) {
        console.error('Failed to archive NCR:', archiveError);
        toast.error('Failed to archive the NCR.');
    } finally {
        const remainingIds = new Set(archivingIds.value);
        remainingIds.delete(ncr.id);
        archivingIds.value = remainingIds;
    }
}

async function resetDemoNcr(ncr) {
    if (String(ncr.id) !== DEMO_NCR_ID || resettingDemoIds.value.has(ncr.id)) {
        return;
    }

    resettingDemoIds.value = new Set(resettingDemoIds.value).add(ncr.id);

    try {
        const response = await axios.get(
            `http://localhost:3000/ncrForms/${encodeURIComponent(DEMO_NCR_ID)}`
        );
        if (
            String(response.data.id) !== DEMO_NCR_ID ||
            response.data.ncrNumber !== DEMO_NCR_NUMBER
        ) {
            throw new Error('The selected record does not match the demo NCR identifiers.');
        }

        await axios.delete(
            `http://localhost:3000/ncrForms/${encodeURIComponent(DEMO_NCR_ID)}`
        );
        ncrs.value = ncrs.value.filter(item => String(item.id) !== DEMO_NCR_ID);
        toast.success('Demo NCR reset. You can load the demo data and start again.');
    } catch (resetError) {
        console.error('Failed to reset the demo NCR:', resetError);
        toast.error('Could not reset the demo NCR. Please try again.');
    } finally {
        const remainingIds = new Set(resettingDemoIds.value);
        remainingIds.delete(ncr.id);
        resettingDemoIds.value = remainingIds;
    }
}

onMounted(loadNcrs);
</script>

<template>
    <main class="row justify-content-center">
            <header class="form-header mb-4">
                <span class="header-extra">QUALITY MANAGEMENT NCR</span>
                <h1 class="h2 mb-2">NCR Log</h1>
                <p class="text-secondary mb-0">
                    View current and completed NCRs or update an existing report.
                </p>
            </header>

            <div class="d-flex justify-content-between align-items-center gap-3 mb-4">
                <p class="mb-0" aria-live="polite">{{ filteredNcrs.length }} reports</p>
                <RouterLink class="btn btn-primary" to="/reports/create">Create NCR</RouterLink>
            </div>

            <label for="ncrSearch" class="form-label">Search by NCR Number</label>
            <input
                id="ncrSearch"
                v-model="search"
                class="form-control mb-4"
                type="search"
                placeholder="Search NCR number, e.g. 2026-011"
            >

            <div class="d-flex flex-wrap align-items-center gap-4 mb-3 ncr-log-filters">
                <div class="form-check">
                    <input id="activeOnly" v-model="activeOnly" class="form-check-input" type="checkbox" @change="updateActiveFilter">
                    <label class="form-check-label" for="activeOnly">Show Active</label>
                </div>
                <div class="form-check">
                    <input id="closedOnly" v-model="closedOnly" class="form-check-input" type="checkbox" @change="updateClosedFilter">
                    <label class="form-check-label" for="closedOnly">Show Closed</label>
                </div>
                <div class="form-check">
                    <input id="engineeringOnly" v-model="engineeringOnly" class="form-check-input" type="checkbox">
                    <label class="form-check-label" for="engineeringOnly">Engineering Required</label>
                </div>
                <div class="d-flex align-items-center gap-2">
                    <label for="stageFilter" class="fw-semibold">Stage</label>
                    <select id="stageFilter" v-model="stage" class="form-select">
                        <option value="">All Stages</option>
                        <option>QI Review</option>
                        <option>Engineering Review</option>
                        <option>Engineering Draft</option>
                        <option>Operations Review</option>
                        <option>Operations Draft</option>
                        <option>Final Review</option>
                        <option>Completed</option>
                    </select>
                </div>
                <button
    type="button"
    class="btn btn-outline-secondary"
    @click="resetFilters"
>
    <i class="bi bi-arrow-counterclockwise me-1"></i>
    Reset Filters
</button>
            </div>

            <div v-if="loading" class="py-4 text-center" role="status">Loading NCRs...</div>
            <div v-else-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
            <div v-else class="table-responsive ncr-log-table-wrapper">
                <table class="table ncr-log-table align-middle">
                    <thead>
                        <tr>
                            <th scope="col">NCR Number</th>
                            <th scope="col">Supplier</th>
                            <th scope="col">Date Created</th>
                            <th
                                scope="col"
                                :aria-sort="statusSortDirection === null
                                    ? 'none'
                                    : statusSortDirection === 'asc'
                                        ? 'ascending'
                                        : 'descending'"
                            >
                                <button
                                    class="status-sort-button"
                                    type="button"
                                    :aria-label="statusSortDirection === null
                                        ? 'Sort by NCR lifecycle progress'
                                        : `Sort by NCR lifecycle progress, ${statusSortDirection === 'asc' ? 'ascending' : 'descending'}`"
                                    @click="toggleStatusSort"
                                >
                                    Status
                                    <span aria-hidden="true">
                                        {{ statusSortDirection === 'asc' ? '↑' : statusSortDirection === 'desc' ? '↓' : '↕' }}
                                    </span>
                                </button>
                            </th>
                            <th scope="col">Current Stage</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="ncr in sortedNcrs"
                            :key="ncr.id"
                            :class="{
                                'ncr-demo-row': String(ncr.id) === DEMO_NCR_ID &&
                                    ncr.ncrNumber === DEMO_NCR_NUMBER
                            }"
                        >
                            <td>{{ ncr.ncrNumber }}</td>
                            <td>{{ ncr.qualityInspector?.supplier || ncr.supplier || 'N/A' }}</td>
                            <td>{{ ncr.dateCreated }}</td>
                            <td>
                                <NCRProgress
                                    :stage="ncr.stage"
                                    :engineering-required="ncr.qualityInspector?.engineeringRequired"
                                />
                            </td>
                            <td><span class="ncr-stage">{{ ncr.stage || 'N/A' }}</span></td>
                            <td>
                                <div class="d-flex flex-nowrap gap-2">
                                    <RouterLink class="btn btn-primary" :to="{ name: 'details', query: { id: ncr.id } }">
                                        Details
                                    </RouterLink>
                                    <button
                                        v-if="ncr.stage === 'Completed' || ncr.status === 'Closed'"
                                        class="btn btn-secondary"
                                        type="button"
                                        :disabled="archivingIds.has(ncr.id)"
                                        @click="requestArchive(ncr)"
                                    >
                                        {{ archivingIds.has(ncr.id) ? 'Archiving...' : 'Archive!' }}
                                    </button>
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Operations Review'"
                                        class="btn btn-secondary"
                                        :to="{ name: 'purchasing-operations', query: { id: ncr.id } }"
                                    >
                                        Create Ops
                                    </RouterLink>
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Engineering Review'"
                                        class="btn btn-secondary"
                                        :to="{ name: 'engineering-review', query: { id: ncr.id } }"
                                    >
                                        Create Eng
                                    </RouterLink>
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Engineering Draft'"
                                        class="btn btn-secondary"
                                        :to="{ name: 'engineering-review', query: { id: ncr.id } }"
                                    >
                                        Edit Eng
                                    </RouterLink>
                                    <RouterLink
                                        v-else-if="ncr.stage === 'Operations Draft'"
                                        class="btn btn-secondary"
                                        :to="{ name: 'purchasing-operations', query: { id: ncr.id } }"
                                    >
                                        Edit Ops
                                    </RouterLink>
                                    <button
                                        v-else-if="ncr.stage === 'Final Review'"
                                        class="btn btn-secondary"
                                        type="button"
                                        disabled
                                    >
                                        Final Review
                                    </button>
                                    <RouterLink
                                        v-else
                                        class="btn btn-secondary"
                                        :to="{ name: 'edit', query: { id: ncr.id } }"
                                    >
                                        Edit QI
                                    </RouterLink>
                                    <button
                                        v-if="String(ncr.id) === DEMO_NCR_ID"
                                        class="demo-reset-button"
                                        type="button"
                                        title="Reset Demo NCR"
                                        aria-label="Reset Demo NCR"
                                        :disabled="resettingDemoIds.has(ncr.id)"
                                        @click="resetDemoNcr(ncr)"
                                    >
                                        ×
                                    </button>
                                </div>
                            </td>
                        </tr>
                        <tr v-if="sortedNcrs.length === 0">
                            <td colspan="6" class="text-center text-secondary py-4">No matching NCRs found.</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <dialog
                ref="archiveDialog"
                class="archive-confirmation"
                aria-labelledby="archive-confirmation-title"
                @cancel="cancelArchive"
                @close="pendingArchive = null"
            >
                <h2 id="archive-confirmation-title">Confirm archive</h2>
                <p>
                    Are you sure you want to archive
                    <strong>{{ pendingArchive?.ncrNumber }}</strong>?
                </p>
                <div class="d-flex justify-content-end gap-2">
                    <button
                        class="btn btn-secondary"
                        type="button"
                        :disabled="pendingArchive && archivingIds.has(pendingArchive.id)"
                        @click="archiveDialog?.close()"
                    >
                        Cancel
                    </button>
                    <button
                        class="btn btn-primary"
                        type="button"
                        :disabled="!pendingArchive || archivingIds.has(pendingArchive.id)"
                        @click="archiveNcr(pendingArchive)"
                    >
                        {{ pendingArchive && archivingIds.has(pendingArchive.id) ? 'Archiving...' : 'Archive!' }}
                    </button>
                </div>
            </dialog>
    </main>
</template>

<style scoped>
.status-sort-button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.status-sort-button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
}

.ncr-log-table > tbody > tr.ncr-demo-row > * {
    background-color: #cff4fc !important;
}

.demo-reset-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    min-width: 36px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #dc3545;
    cursor: pointer;
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1;
}

.demo-reset-button:hover:not(:disabled) {
    background: #f8d7da;
}

.demo-reset-button:disabled {
    cursor: wait;
    opacity: 0.6;
}

.demo-reset-button:focus-visible {
    outline: 2px solid #dc3545;
    outline-offset: 2px;
}
</style>
